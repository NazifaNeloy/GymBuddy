import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as photos from '../services/storage/photos';
import { persistStorage } from '../services/storage/persistStorage';
import { mergeRows } from '../services/sync/merge';
import * as queue from '../services/sync/queue';
import { registerPullTarget, registerPushHandler } from '../services/sync/syncEngine';
import { parseDateKey, todayKey } from '../utils/date';
import { newId, nowIso } from '../utils/id';
import { useAuthStore } from './authStore';

export const BODY_STAT_COLUMNS =
  'id, user_id, measured_on, weight_kg, body_fat_pct, photo_path, notes, created_at, updated_at, deleted_at, synced_at';

/** Queue "table" for photo uploads/removals; sent by the push handler below, not upserted. */
export const PHOTO_QUEUE_TABLE = 'storage:progress-photos';

// Limits mirror the database check constraints on public.body_stats.
export const WEIGHT_KG_MIN = 20;
export const WEIGHT_KG_MAX = 400;
export const BODY_FAT_MIN = 2;
export const BODY_FAT_MAX = 75;
export const NOTES_MAX = 500;

// Columns the client writes (synced_at is set by the database).
const bodyStatPayload = (r) => ({
  id: r.id,
  user_id: r.user_id,
  measured_on: r.measured_on,
  weight_kg: r.weight_kg,
  body_fat_pct: r.body_fat_pct,
  photo_path: r.photo_path,
  notes: r.notes,
  created_at: r.created_at,
  updated_at: r.updated_at,
  deleted_at: r.deleted_at,
});

const toNumber = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const round = (v, places) => Math.round(v * 10 ** places) / 10 ** places;

/** Postgres numeric columns arrive as strings; store numbers locally. */
const normalize = (r) => ({ ...r, weight_kg: toNumber(r.weight_kg), body_fat_pct: toNumber(r.body_fat_pct) });

/**
 * Check an entry before saving. Weight is in kg (convert lb input with utils/units first).
 * Returns { values, errors }; `errors` is empty when the entry is valid.
 */
export function validateBodyStat({ measuredOn, weightKg, bodyFatPct, notes, hasPhoto = false }, today = todayKey()) {
  const errors = {};
  const weight = toNumber(weightKg);
  const fat = toNumber(bodyFatPct);
  const text = typeof notes === 'string' ? notes.trim() : '';
  const date = measuredOn ?? today;

  if (!parseDateKey(date)) errors.measuredOn = 'Enter a valid date.';
  else if (date > today) errors.measuredOn = "The date can't be in the future.";

  if (weight !== null && !(Number.isFinite(weight) && weight >= WEIGHT_KG_MIN && weight <= WEIGHT_KG_MAX)) {
    errors.weightKg = `Weight must be between ${WEIGHT_KG_MIN} and ${WEIGHT_KG_MAX} kg.`;
  }
  if (fat !== null && !(Number.isFinite(fat) && fat >= BODY_FAT_MIN && fat <= BODY_FAT_MAX)) {
    errors.bodyFatPct = `Body fat must be between ${BODY_FAT_MIN}% and ${BODY_FAT_MAX}%.`;
  }
  if (text.length > NOTES_MAX) errors.notes = `Notes can be at most ${NOTES_MAX} characters.`;
  if (weight === null && fat === null && !hasPhoto) errors.form = 'Add a weight, body fat or a photo.';

  return {
    errors,
    values: {
      measured_on: date,
      weight_kg: weight === null ? null : round(weight, 2),
      body_fat_pct: fat === null ? null : round(fat, 1),
      notes: text || null,
    },
  };
}

const initialState = {
  entries: {}, // id -> body_stats row
  localPhotos: {}, // photo_path -> local file URI, until the upload succeeds (lets the UI show it offline)
  cursor: null,
};

function currentUserId() {
  const id = useAuthStore.getState().user?.id;
  if (!id) throw new Error('Not signed in');
  return id;
}

/**
 * Body-weight log and progress photos. Offline-first like workouts:
 *  - the row is saved locally at once and queued for upload;
 *  - a new photo is queued *before* its row, so it normally reaches Storage first;
 *  - replaced or deleted photos are removed from Storage after the row stops pointing at them.
 */
export const useBodyStatsStore = create(
  persist(
    (set, get) => {
      async function commitRow(row, localPhotos = get().localPhotos) {
        set({ entries: { ...get().entries, [row.id]: row }, localPhotos });
        await queue.enqueue({ table: 'body_stats', payload: bodyStatPayload(row) });
      }

      /** Queue removal of a stored photo, cancelling its upload if it never happened. */
      async function dropPhoto(path) {
        await queue.discard(PHOTO_QUEUE_TABLE, path);
        await queue.enqueue({ table: PHOTO_QUEUE_TABLE, op: 'remove', payload: { id: path, path } });
      }

      function newPhoto(userId, photo, localPhotos) {
        const path = photos.photoPath(userId, newId());
        return {
          path,
          localPhotos: { ...localPhotos, [path]: photo.uri },
          job: { id: path, path, uri: photo.uri, contentType: photo.mimeType ?? 'image/jpeg' },
        };
      }

      return {
        ...initialState,

        /**
         * values: { measuredOn?: 'YYYY-MM-DD', weightKg?, bodyFatPct?, notes?, photo?: { uri, mimeType } }
         * Returns { ok: true, id } or { ok: false, errors }.
         */
        async addEntry(values, { userId = currentUserId(), now = nowIso(), today = todayKey() } = {}) {
          const { errors, values: clean } = validateBodyStat({ ...values, hasPhoto: Boolean(values.photo) }, today);
          if (Object.keys(errors).length) return { ok: false, errors };

          let localPhotos = get().localPhotos;
          let photoPath = null;
          if (values.photo) {
            const p = newPhoto(userId, values.photo, localPhotos);
            ({ localPhotos, path: photoPath } = p);
            await queue.enqueue({ table: PHOTO_QUEUE_TABLE, op: 'upload', payload: p.job });
          }
          const row = {
            id: newId(),
            user_id: userId,
            ...clean,
            photo_path: photoPath,
            created_at: now,
            updated_at: now,
            deleted_at: null,
          };
          await commitRow(row, localPhotos);
          return { ok: true, id: row.id };
        },

        /**
         * Edit an entry. `photo`: undefined = keep, null = remove, { uri, mimeType } = replace.
         * Returns { ok: true } or { ok: false, errors }.
         */
        async updateEntry(id, values, { now = nowIso(), today = todayKey() } = {}) {
          const row = get().entries[id];
          if (!row || row.deleted_at) return { ok: false, errors: { form: 'This entry no longer exists.' } };

          const merged = {
            measuredOn: 'measuredOn' in values ? values.measuredOn : row.measured_on,
            weightKg: 'weightKg' in values ? values.weightKg : row.weight_kg,
            bodyFatPct: 'bodyFatPct' in values ? values.bodyFatPct : row.body_fat_pct,
            notes: 'notes' in values ? values.notes : row.notes,
          };
          const keepPhoto = values.photo === undefined;
          const hasPhoto = keepPhoto ? Boolean(row.photo_path) : Boolean(values.photo);
          const { errors, values: clean } = validateBodyStat({ ...merged, hasPhoto }, today);
          if (Object.keys(errors).length) return { ok: false, errors };

          let localPhotos = get().localPhotos;
          let photoPath = row.photo_path;
          if (!keepPhoto && values.photo) {
            const p = newPhoto(row.user_id, values.photo, localPhotos);
            ({ localPhotos, path: photoPath } = p);
            // A still-pending row would keep its queue position (coalescing) and could upload before
            // the new photo; drop it so the row is re-queued behind the photo below.
            await queue.discard('body_stats', row.id);
            await queue.enqueue({ table: PHOTO_QUEUE_TABLE, op: 'upload', payload: p.job });
          } else if (!keepPhoto) {
            photoPath = null;
          }

          const oldPath = row.photo_path;
          if (oldPath && oldPath !== photoPath) {
            localPhotos = { ...localPhotos };
            delete localPhotos[oldPath];
          }
          await commitRow({ ...row, ...clean, photo_path: photoPath, updated_at: now }, localPhotos);
          if (oldPath && oldPath !== photoPath) await dropPhoto(oldPath);
          return { ok: true };
        },

        /** Soft-delete an entry and remove its photo from Storage. */
        async deleteEntry(id, { now = nowIso() } = {}) {
          const row = get().entries[id];
          if (!row || row.deleted_at) return false;
          let localPhotos = get().localPhotos;
          if (row.photo_path) {
            localPhotos = { ...localPhotos };
            delete localPhotos[row.photo_path];
          }
          await commitRow({ ...row, deleted_at: now, updated_at: now }, localPhotos);
          if (row.photo_path) await dropPhoto(row.photo_path);
          return true;
        },

        /** Called by the sync engine once a photo is in Storage: show it from there from now on. */
        handlePhotoUploaded(path) {
          if (!(path in get().localPhotos)) return;
          const localPhotos = { ...get().localPhotos };
          delete localPhotos[path];
          set({ localPhotos });
        },

        /** The local file vanished before it could be uploaded: unlink it so the row stays valid. */
        async handlePhotoMissing(path, { now = nowIso() } = {}) {
          const localPhotos = { ...get().localPhotos };
          delete localPhotos[path];
          set({ localPhotos });
          const row = Object.values(get().entries).find((r) => r.photo_path === path);
          if (!row) return;
          if (row.weight_kg === null && row.body_fat_pct === null) {
            // A photo-only entry has nothing left to keep.
            await commitRow({ ...row, photo_path: null, deleted_at: row.deleted_at ?? now, updated_at: now });
          } else {
            await commitRow({ ...row, photo_path: null, updated_at: now });
          }
        },

        applyRemote(rows, cursor) {
          const { rows: merged } = mergeRows(get().entries, rows.map(normalize));
          set({ entries: merged, cursor });
        },

        reset() {
          set({ ...initialState });
        },
      };
    },
    {
      name: 'gymbuddy.bodyStats.v1',
      storage: persistStorage,
      partialize: (s) => ({ entries: s.entries, localPhotos: s.localPhotos, cursor: s.cursor }),
    }
  )
);

// ---- Selectors (pure: call inside useMemo with the raw `entries` map) ----

/** Live entries, newest first. */
export function selectBodyStats(state) {
  return Object.values(state.entries)
    .filter((r) => !r.deleted_at)
    .sort((a, b) => b.measured_on.localeCompare(a.measured_on) || b.created_at.localeCompare(a.created_at));
}

/** One weight per day (the latest entry that day), oldest first — for the weight chart. */
export function selectWeightSeries(state) {
  const byDay = new Map();
  for (const r of selectBodyStats(state)) {
    if (r.weight_kg !== null && !byDay.has(r.measured_on)) byDay.set(r.measured_on, r.weight_kg);
  }
  return [...byDay.entries()].map(([date, weightKg]) => ({ date, weightKg })).sort((a, b) => a.date.localeCompare(b.date));
}

/** Most recent logged weight, or null. */
export function selectLatestWeight(state) {
  const series = selectWeightSeries(state);
  return series.length ? series[series.length - 1] : null;
}

/** Live entries that have a photo, newest first. */
export function selectPhotoEntries(state) {
  return selectBodyStats(state).filter((r) => r.photo_path);
}

/**
 * URI to display an entry's photo: the local file while the upload is pending,
 * otherwise a signed URL (null if unavailable, e.g. offline).
 */
export async function resolvePhotoUri(row, state = useBodyStatsStore.getState()) {
  if (!row?.photo_path) return null;
  return state.localPhotos[row.photo_path] ?? photos.getSignedUrl(row.photo_path);
}

// ---- Sync wiring ----

registerPullTarget({
  table: 'body_stats',
  columns: BODY_STAT_COLUMNS,
  getCursor: () => useBodyStatsStore.getState().cursor,
  applyRemote: (rows, cursor) => useBodyStatsStore.getState().applyRemote(rows, cursor),
});

registerPushHandler(PHOTO_QUEUE_TABLE, async (payload, op) => {
  if (op === 'remove') {
    await photos.removePhoto(payload.path);
    return;
  }
  try {
    await photos.uploadPhoto(payload);
  } catch (error) {
    if (error?.code === 'file_missing') {
      // Permanent: retrying can never succeed. Drop the job and unlink the photo from its row.
      await useBodyStatsStore.getState().handlePhotoMissing(payload.path);
      return;
    }
    throw error;
  }
  useBodyStatsStore.getState().handlePhotoUploaded(payload.path);
});

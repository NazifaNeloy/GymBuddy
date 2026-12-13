import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from '../services/storage/persistStorage';
import * as queue from '../services/sync/queue';
import { registerPullTarget } from '../services/sync/syncEngine';
import { formatTimeOfDay, parseTimeOfDay } from '../utils/date';
import { nowIso } from '../utils/id';
import { useAuthStore } from './authStore';

export const PROFILE_COLUMNS =
  'id, display_name, avatar_path, unit_system, theme, experience_level, goal, weekly_target, reminders_enabled, reminder_time, onboarding_completed, created_at, updated_at, synced_at';

// Values and limits mirror the check constraints on public.profiles.
export const THEMES = ['system', 'light', 'dark'];
export const UNIT_SYSTEMS = ['kg', 'lb'];
export const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'];
export const GOALS = ['strength', 'muscle', 'general_fitness', 'weight_loss'];
export const DISPLAY_NAME_MAX = 60;
export const DEFAULT_REMINDER_TIME = '18:00:00';

/** Same defaults as the database columns, used until the profile row has been pulled. */
export const DEFAULT_SETTINGS = {
  display_name: null,
  unit_system: 'kg',
  theme: 'system',
  experience_level: 'beginner',
  goal: null,
  weekly_target: 3,
  reminders_enabled: false,
  reminder_time: null,
  onboarding_completed: false,
};

const oneOf = (list, message) => (v) => (list.includes(v) ? { value: v } : { error: message });

const FIELD_RULES = {
  display_name: (v) => {
    const text = typeof v === 'string' ? v.trim() : '';
    if (text.length > DISPLAY_NAME_MAX) return { error: `Name can be at most ${DISPLAY_NAME_MAX} characters.` };
    return { value: text || null };
  },
  unit_system: oneOf(UNIT_SYSTEMS, 'Choose kg or lb.'),
  theme: oneOf(THEMES, 'Choose System, Light or Dark.'),
  experience_level: oneOf(EXPERIENCE_LEVELS, 'Choose an experience level.'),
  goal: (v) => (v === null || GOALS.includes(v) ? { value: v } : { error: 'Choose a goal.' }),
  weekly_target: (v) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= 7 ? { value: n } : { error: 'Weekly target must be 1–7 workouts.' };
  },
  reminders_enabled: (v) => ({ value: Boolean(v) }),
  reminder_time: (v) => {
    if (v === null) return { value: null };
    const t = parseTimeOfDay(v);
    return t ? { value: formatTimeOfDay(t) } : { error: 'Enter a time like 18:30.' };
  },
  onboarding_completed: (v) => ({ value: Boolean(v) }),
};

/** Validate a partial settings patch. Unknown keys are ignored. Returns { values, errors }. */
export function validateSettings(patch) {
  const values = {};
  const errors = {};
  for (const [key, raw] of Object.entries(patch)) {
    const rule = FIELD_RULES[key];
    if (!rule) continue;
    const result = rule(raw);
    if ('error' in result) errors[key] = result.error;
    else values[key] = result.value;
  }
  return { values, errors };
}

const initialState = {
  profile: null, // last profiles row pulled from the server
  pending: {}, // local edits not yet confirmed by a pull: field -> value
  pendingUpdatedAt: null, // updated_at sent with those edits
  cursor: null,
};

function currentUserId() {
  const id = useAuthStore.getState().user?.id;
  if (!id) throw new Error('Not signed in');
  return id;
}

/** Effective value of one setting: local edit, else server value, else default. */
export function selectSetting(state, key) {
  if (key in state.pending) return state.pending[key];
  const fromServer = state.profile?.[key];
  return fromServer === undefined ? DEFAULT_SETTINGS[key] : fromServer;
}

/** React hook for one setting (returns a primitive, so it never causes extra renders). */
export const useSetting = (key) => useSettingsStore((s) => selectSetting(s, key));

/**
 * The user's settings and onboarding answers (one `profiles` row, created by a trigger on sign-up).
 *
 * Offline-first: an edit applies at once and is queued. Only the edited fields are sent
 * (accumulated in `pending`, so a coalesced queue entry still carries all of them); this way an
 * edit made before the first pull can never blank out fields we have not downloaded yet.
 * When a pull returns a row at least as new as our edits, the server has them and `pending` clears.
 */
export const useSettingsStore = create(
  persist(
    (set, get) => ({
      ...initialState,

      /** Change one or more settings. Returns { ok: true } or { ok: false, errors }. */
      async updateSettings(patch, { userId = currentUserId(), now = nowIso() } = {}) {
        const { values, errors } = validateSettings(patch);
        if (Object.keys(errors).length) return { ok: false, errors };
        if (!Object.keys(values).length) return { ok: true };

        if (values.reminders_enabled && !values.reminder_time && !selectSetting(get(), 'reminder_time')) {
          values.reminder_time = DEFAULT_REMINDER_TIME;
        }
        const pending = { ...get().pending, ...values };
        set({ pending, pendingUpdatedAt: now });
        await queue.enqueue({ table: 'profiles', payload: { id: userId, ...pending, updated_at: now } });
        return { ok: true };
      },

      /** Save onboarding answers and mark onboarding done. */
      completeOnboarding({ goal = null, experienceLevel = 'beginner', unitSystem = 'kg', weeklyTarget = 3 } = {}, opts) {
        return get().updateSettings(
          {
            goal,
            experience_level: experienceLevel,
            unit_system: unitSystem,
            weekly_target: weeklyTarget,
            onboarding_completed: true,
          },
          opts
        );
      },

      applyRemote(rows, cursor) {
        const row = rows[rows.length - 1];
        if (!row) {
          set({ cursor });
          return;
        }
        const { pendingUpdatedAt } = get();
        // Last write wins: our edits are on the server (or were overruled by a newer edit elsewhere).
        const confirmed = !pendingUpdatedAt || row.updated_at >= pendingUpdatedAt;
        set({
          profile: row,
          cursor,
          ...(confirmed ? { pending: {}, pendingUpdatedAt: null } : {}),
        });
      },

      /** On sign-out: settings belong to the user, so the app returns to the defaults. */
      reset() {
        set({ ...initialState });
      },
    }),
    {
      name: 'gymbuddy.settings.v1',
      storage: persistStorage,
      partialize: (s) => ({
        profile: s.profile,
        pending: s.pending,
        pendingUpdatedAt: s.pendingUpdatedAt,
        cursor: s.cursor,
      }),
    }
  )
);

registerPullTarget({
  table: 'profiles',
  columns: PROFILE_COLUMNS,
  getCursor: () => useSettingsStore.getState().cursor,
  applyRemote: (rows, cursor) => useSettingsStore.getState().applyRemote(rows, cursor),
});

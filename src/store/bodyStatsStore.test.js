import AsyncStorage from '@react-native-async-storage/async-storage';
import * as photos from '../services/storage/photos';
import * as queue from '../services/sync/queue';
import { registerPullTarget, registerPushHandler } from '../services/sync/syncEngine';
import {
  PHOTO_QUEUE_TABLE,
  resolvePhotoUri,
  selectBodyStats,
  selectLatestWeight,
  selectPhotoEntries,
  selectWeightSeries,
  useBodyStatsStore,
  validateBodyStat,
} from './bodyStatsStore';

jest.mock('../services/sync/syncEngine', () => ({
  registerPullTarget: jest.fn(),
  registerPushHandler: jest.fn(),
  syncNow: jest.fn(),
}));
jest.mock('../services/storage/photos', () => ({
  ...jest.requireActual('../services/storage/photos'),
  uploadPhoto: jest.fn(),
  removePhoto: jest.fn(),
  getSignedUrl: jest.fn(),
}));

// Captured at import time (before beforeEach clears mock calls).
const pullTarget = registerPullTarget.mock.calls[0][0];
const [photoQueueTable, pushPhoto] = registerPushHandler.mock.calls[0];

const USER = 'user-1';
const TODAY = '2026-12-06';
const T0 = '2026-12-06T08:00:00.000Z';
const T1 = '2026-12-06T09:00:00.000Z';
const store = () => useBodyStatsStore.getState();
const opts = (now = T0) => ({ userId: USER, now, today: TODAY });
const PHOTO = { uri: 'file:///cache/new.jpg', mimeType: 'image/jpeg' };
const queued = async () => (await queue.getAll()).map((e) => `${e.table}:${e.op}`);

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queue.__resetForTests();
  store().reset();
  photos.uploadPhoto.mockResolvedValue();
  photos.removePhoto.mockResolvedValue();
  photos.getSignedUrl.mockResolvedValue('https://signed/url');
});

describe('validateBodyStat', () => {
  it('accepts a weight and cleans the values', () => {
    expect(validateBodyStat({ weightKg: '72.456', notes: '  morning  ' }, TODAY)).toEqual({
      errors: {},
      values: { measured_on: TODAY, weight_kg: 72.46, body_fat_pct: null, notes: 'morning' },
    });
  });

  it('requires a weight, body fat or photo', () => {
    expect(validateBodyStat({}, TODAY).errors).toEqual({ form: 'Add a weight, body fat or a photo.' });
    expect(validateBodyStat({ hasPhoto: true }, TODAY).errors).toEqual({});
  });

  it('enforces the database limits and rejects future dates', () => {
    const { errors } = validateBodyStat(
      { measuredOn: '2026-12-07', weightKg: 10, bodyFatPct: 80, notes: 'x'.repeat(501) },
      TODAY
    );
    expect(Object.keys(errors).sort()).toEqual(['bodyFatPct', 'measuredOn', 'notes', 'weightKg']);
    expect(validateBodyStat({ measuredOn: '2026-02-30', weightKg: 70 }, TODAY).errors.measuredOn).toBeDefined();
    expect(validateBodyStat({ weightKg: 'abc' }, TODAY).errors.weightKg).toBeDefined();
  });
});

describe('addEntry', () => {
  it('saves locally at once and queues the row without server-only columns', async () => {
    const result = await store().addEntry({ weightKg: 72.5 }, opts());
    expect(result).toEqual({ ok: true, id: expect.any(String) });
    expect(store().entries[result.id]).toMatchObject({ user_id: USER, measured_on: TODAY, weight_kg: 72.5, photo_path: null });
    const [entry] = await queue.getAll();
    expect(entry).toMatchObject({ table: 'body_stats', op: 'upsert', rowId: result.id });
    expect(entry.payload).not.toHaveProperty('synced_at');
  });

  it('returns errors and saves nothing when invalid', async () => {
    await expect(store().addEntry({ weightKg: 5 }, opts())).resolves.toMatchObject({ ok: false });
    expect(store().entries).toEqual({});
    expect(await queue.getAll()).toEqual([]);
  });

  it('queues the photo upload before its row, in the user folder, and keeps the local file for display', async () => {
    const { id } = await store().addEntry({ photo: PHOTO }, opts());
    const row = store().entries[id];
    expect(row.photo_path).toMatch(new RegExp(`^${USER}/[0-9a-f-]{36}\\.jpg$`));
    expect(await queued()).toEqual([`${PHOTO_QUEUE_TABLE}:upload`, 'body_stats:upsert']);
    const [job] = await queue.getAll();
    expect(job.payload).toEqual({ id: row.photo_path, path: row.photo_path, uri: PHOTO.uri, contentType: 'image/jpeg' });
    expect(store().localPhotos[row.photo_path]).toBe(PHOTO.uri);
  });
});

describe('updateEntry', () => {
  it('edits values and re-queues the row (coalesced)', async () => {
    const { id } = await store().addEntry({ weightKg: 72 }, opts());
    await expect(store().updateEntry(id, { weightKg: 71.4, bodyFatPct: 18 }, opts(T1))).resolves.toEqual({ ok: true });
    expect(store().entries[id]).toMatchObject({ weight_kg: 71.4, body_fat_pct: 18, updated_at: T1 });
    expect(await queued()).toEqual(['body_stats:upsert']);
  });

  it('replaces a photo: cancels the old upload, uploads the new one, then removes the old object', async () => {
    const { id } = await store().addEntry({ weightKg: 72, photo: { uri: 'file:///old.jpg' } }, opts());
    const oldPath = store().entries[id].photo_path;

    await store().updateEntry(id, { photo: PHOTO }, opts(T1));
    const newPath = store().entries[id].photo_path;
    expect(newPath).not.toBe(oldPath);

    const entries = await queue.getAll();
    expect(entries.map((e) => `${e.table}:${e.op}:${e.rowId === oldPath ? 'old' : e.rowId === newPath ? 'new' : 'row'}`)).toEqual([
      `${PHOTO_QUEUE_TABLE}:upload:new`,
      'body_stats:upsert:row',
      `${PHOTO_QUEUE_TABLE}:remove:old`,
    ]);
    expect(store().localPhotos).toEqual({ [newPath]: PHOTO.uri });
  });

  it('removes a photo when photo is null, but not if nothing else would be left', async () => {
    const { id } = await store().addEntry({ weightKg: 72, photo: PHOTO }, opts());
    await expect(store().updateEntry(id, { photo: null }, opts(T1))).resolves.toEqual({ ok: true });
    expect(store().entries[id].photo_path).toBeNull();
    expect(await queued()).toEqual(['body_stats:upsert', `${PHOTO_QUEUE_TABLE}:remove`]);

    const photoOnly = await store().addEntry({ photo: PHOTO }, opts());
    await expect(store().updateEntry(photoOnly.id, { photo: null }, opts(T1))).resolves.toMatchObject({
      ok: false,
      errors: { form: expect.any(String) },
    });
  });

  it('refuses unknown or deleted entries', async () => {
    await expect(store().updateEntry('nope', { weightKg: 70 }, opts())).resolves.toMatchObject({ ok: false });
  });
});

describe('deleteEntry', () => {
  it('soft-deletes the row and queues removal of its photo', async () => {
    const { id } = await store().addEntry({ weightKg: 72, photo: PHOTO }, opts());
    const path = store().entries[id].photo_path;
    await expect(store().deleteEntry(id, { now: T1 })).resolves.toBe(true);
    expect(store().entries[id]).toMatchObject({ deleted_at: T1, updated_at: T1 });
    expect(await queued()).toEqual(['body_stats:upsert', `${PHOTO_QUEUE_TABLE}:remove`]);
    expect(store().localPhotos[path]).toBeUndefined();
    await expect(store().deleteEntry(id)).resolves.toBe(false);
  });
});

describe('photo push handler (used by the sync engine)', () => {
  it('is registered for the photo queue table', () => {
    expect(photoQueueTable).toBe(PHOTO_QUEUE_TABLE);
  });

  it('uploads, then shows the photo from Storage instead of the local file', async () => {
    const { id } = await store().addEntry({ photo: PHOTO }, opts());
    const [job] = await queue.getAll();
    await pushPhoto(job.payload, job.op);
    expect(photos.uploadPhoto).toHaveBeenCalledWith(job.payload);
    expect(store().localPhotos).toEqual({});
    await expect(resolvePhotoUri(store().entries[id])).resolves.toBe('https://signed/url');
  });

  it('removes stored photos', async () => {
    await pushPhoto({ id: 'u/a.jpg', path: 'u/a.jpg' }, 'remove');
    expect(photos.removePhoto).toHaveBeenCalledWith('u/a.jpg');
  });

  it('rethrows upload errors so the engine retries with backoff', async () => {
    const error = new TypeError('Network request failed');
    photos.uploadPhoto.mockRejectedValue(error);
    await expect(pushPhoto({ id: 'p', path: 'p', uri: 'file:///x' }, 'upload')).rejects.toBe(error);
  });

  it('unlinks a photo whose local file vanished, keeping the rest of the entry', async () => {
    const { id } = await store().addEntry({ weightKg: 72, photo: PHOTO }, opts());
    const [job] = await queue.getAll();
    photos.uploadPhoto.mockRejectedValue(new photos.PhotoError('file_missing', 'gone'));

    await expect(pushPhoto(job.payload, job.op)).resolves.toBeUndefined();
    expect(store().entries[id]).toMatchObject({ photo_path: null, weight_kg: 72, deleted_at: null });
    expect(store().localPhotos).toEqual({});
    const rowEntry = (await queue.getAll()).find((e) => e.table === 'body_stats');
    expect(rowEntry.payload.photo_path).toBeNull();
  });

  it('deletes a photo-only entry whose file vanished (it would be empty)', async () => {
    const { id } = await store().addEntry({ photo: PHOTO }, opts());
    const [job] = await queue.getAll();
    photos.uploadPhoto.mockRejectedValue(new photos.PhotoError('file_missing', 'gone'));
    await pushPhoto(job.payload, job.op);
    expect(store().entries[id].deleted_at).not.toBeNull();
    expect(selectBodyStats(store())).toEqual([]);
  });
});

describe('resolvePhotoUri', () => {
  it('prefers the local file while the upload is pending', async () => {
    const { id } = await store().addEntry({ photo: PHOTO }, opts());
    await expect(resolvePhotoUri(store().entries[id])).resolves.toBe(PHOTO.uri);
    expect(photos.getSignedUrl).not.toHaveBeenCalled();
  });

  it('is null without a photo', async () => {
    await expect(resolvePhotoUri({ photo_path: null })).resolves.toBeNull();
  });
});

describe('pull (applyRemote)', () => {
  it('is registered for body_stats with the store cursor', () => {
    expect(pullTarget).toMatchObject({ table: 'body_stats' });
    expect(pullTarget.columns).toContain('synced_at');
  });

  it('converts numeric strings, applies last write wins and stores the cursor', async () => {
    const { id } = await store().addEntry({ weightKg: 72 }, opts(T1));
    pullTarget.applyRemote(
      [
        { id, user_id: USER, measured_on: TODAY, weight_kg: '70.00', body_fat_pct: null, photo_path: null, updated_at: T0, deleted_at: null, created_at: T0 },
        { id: 'remote', user_id: USER, measured_on: '2026-12-01', weight_kg: '74.20', body_fat_pct: '19.5', photo_path: null, updated_at: T0, deleted_at: null, created_at: T0 },
      ],
      'cursor-1'
    );
    expect(store().entries[id].weight_kg).toBe(72); // local edit is newer
    expect(store().entries.remote).toMatchObject({ weight_kg: 74.2, body_fat_pct: 19.5 });
    expect(pullTarget.getCursor()).toBe('cursor-1');
  });
});

describe('selectors', () => {
  it('list newest first, chart one weight per day oldest first, and filter photos', async () => {
    await store().addEntry({ measuredOn: '2026-12-01', weightKg: 74 }, opts(T0));
    await store().addEntry({ measuredOn: '2026-12-03', weightKg: 73 }, opts(T0));
    await store().addEntry({ measuredOn: '2026-12-03', weightKg: 72.8 }, opts(T1)); // later the same day
    await store().addEntry({ measuredOn: '2026-12-04', photo: PHOTO }, opts(T0));
    const deleted = await store().addEntry({ measuredOn: '2026-12-05', weightKg: 60 }, opts(T0));
    await store().deleteEntry(deleted.id, { now: T1 });

    expect(selectBodyStats(store()).map((r) => r.measured_on)).toEqual(['2026-12-04', '2026-12-03', '2026-12-03', '2026-12-01']);
    expect(selectWeightSeries(store())).toEqual([
      { date: '2026-12-01', weightKg: 74 },
      { date: '2026-12-03', weightKg: 72.8 },
    ]);
    expect(selectLatestWeight(store())).toEqual({ date: '2026-12-03', weightKg: 72.8 });
    expect(selectPhotoEntries(store()).map((r) => r.measured_on)).toEqual(['2026-12-04']);
  });

  it('latest weight is null with no entries', () => {
    expect(selectLatestWeight(store())).toBeNull();
  });
});

it('reset clears everything (sign-out)', async () => {
  await store().addEntry({ weightKg: 72, photo: PHOTO }, opts());
  store().reset();
  expect(store()).toMatchObject({ entries: {}, localPhotos: {}, cursor: null });
});

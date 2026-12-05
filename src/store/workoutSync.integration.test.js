import AsyncStorage from '@react-native-async-storage/async-storage';
import { pullRows, upsertRow } from '../services/supabase/repositories/sync';
import * as queue from '../services/sync/queue';
import { syncNow } from '../services/sync/syncEngine';
import { useSyncStore } from './syncStore';
import { selectExerciseRecords, selectWorkoutExercises, useWorkoutStore } from './workoutStore';

jest.mock('../services/supabase/repositories/sync', () => ({
  upsertRow: jest.fn(),
  pullRows: jest.fn(),
}));

const USER = 'user-1';
const T0 = '2026-12-01T10:00:00.000Z';
const T1 = '2026-12-01T10:20:00.000Z';
const T2 = '2026-12-01T10:40:00.000Z';
const opts = (now = T0) => ({ userId: USER, now, getExercise: () => ({ id: 'bench', tracking: 'weight_reps' }) });
const store = () => useWorkoutStore.getState();

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queue.__resetForTests();
  store().reset();
  useSyncStore.getState().reset();
  upsertRow.mockResolvedValue();
  pullRows.mockResolvedValue([]);
});

describe('workout + offline sync integration', () => {
  it('queues many sets offline in parent-before-child order and flushes all on reconnect', async () => {
    const wId = await store().startWorkout({}, opts(T0));
    await store().addExercise(wId, 'bench', opts(T0));
    for (let i = 0; i < 19; i += 1) {
      await store().addSet(wId, 0, opts(T0));
    }
    const sets = selectWorkoutExercises(store(), wId)[0].sets;
    expect(sets).toHaveLength(20);

    for (let i = 0; i < sets.length; i += 1) {
      await store().updateSet(sets[i].id, { weight_kg: 60 + i, reps: 8 }, { now: T1 });
      await store().toggleSetComplete(sets[i].id, { now: T1 });
    }
    await store().finishWorkout(wId, { now: T2 });

    // Offline attempt: fails on the very first upload without dropping or counting attempts.
    upsertRow.mockRejectedValueOnce(new TypeError('Network request failed'));
    const offlineResult = await syncNow({ now: 1000 });
    expect(offlineResult).toEqual({ ok: false, offline: true });
    expect(useSyncStore.getState()).toMatchObject({ pendingCount: 25, lastError: 'No connection' });

    // Reconnect: all 25 rows (1 workout + 20 sets + 4 PRs) upload in parent -> child order.
    upsertRow.mockClear();
    upsertRow.mockResolvedValue();
    await queue.retryAllNow();
    const onlineResult = await syncNow({ now: 2000 });
    expect(onlineResult).toEqual({ ok: true });
    expect(await queue.getAll()).toEqual([]);
    expect(useSyncStore.getState()).toMatchObject({ pendingCount: 0, failedCount: 0, lastError: null });

    const uploadedTables = upsertRow.mock.calls.map(([table]) => table);
    expect(uploadedTables[0]).toBe('workouts');
    expect(uploadedTables.slice(1, 21).every((t) => t === 'workout_sets')).toBe(true);
    expect(uploadedTables.slice(21).every((t) => t === 'personal_records')).toBe(true);
    expect(selectExerciseRecords(store(), 'bench').max_weight.value).toBe(79);
  });

  it('re-uploads a set edited mid-flight during syncNow without losing the newer value', async () => {
    const wId = await store().startWorkout({}, opts(T0));
    await store().addExercise(wId, 'bench', opts(T0));
    const setId = selectWorkoutExercises(store(), wId)[0].sets[0].id;
    await store().updateSet(setId, { weight_kg: 60, reps: 10 }, { now: T0 });

    upsertRow.mockImplementation(async (table, row) => {
      if (table === 'workout_sets' && row.id === setId && row.weight_kg === 60) {
        await store().updateSet(setId, { weight_kg: 67.5 }, { now: T1 });
      }
    });

    await expect(syncNow({ now: 1000 })).resolves.toEqual({ ok: true });
    const setUploads = upsertRow.mock.calls.filter(([t, r]) => t === 'workout_sets' && r.id === setId);
    expect(setUploads.map(([, r]) => r.weight_kg)).toEqual([60, 67.5]);
    expect(await queue.getAll()).toEqual([]);
  });

  it('isolates a server-rejected set (42501) while allowing the workout and sibling sets to sync', async () => {
    const wId = await store().startWorkout({}, opts(T0));
    await store().addExercise(wId, 'bench', opts(T0));
    await store().addSet(wId, 0, opts(T0));
    const [badSet, goodSet] = selectWorkoutExercises(store(), wId)[0].sets;

    upsertRow.mockImplementation(async (table, row) => {
      if (table === 'workout_sets' && row.id === badSet.id) {
        const err = new Error('new row violates row-level security policy');
        err.code = '42501';
        throw err;
      }
    });

    await syncNow({ now: 1000 });
    const remaining = await queue.getAll();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]).toMatchObject({ table: 'workout_sets', rowId: badSet.id, attempts: 1 });
    expect(upsertRow.mock.calls.some(([t, r]) => t === 'workout_sets' && r.id === goodSet.id)).toBe(true);
    expect(useSyncStore.getState()).toMatchObject({ pendingCount: 1, failedCount: 1 });

    // Server accepts on retry after backoff.
    upsertRow.mockResolvedValue();
    await syncNow({ now: 3500 });
    expect(await queue.getAll()).toEqual([]);
  });

  it('survives an app restart mid-queue and finishes uploading remaining sets without duplicating sent ones', async () => {
    const wId = await store().startWorkout({}, opts(T0));
    await store().addExercise(wId, 'bench', opts(T0));
    await store().addSet(wId, 0, opts(T0));
    const [s1, s2] = selectWorkoutExercises(store(), wId)[0].sets;
    await store().updateSet(s1.id, { weight_kg: 50, reps: 8 }, { now: T0 });
    await store().updateSet(s2.id, { weight_kg: 55, reps: 8 }, { now: T0 });

    // Workout and s1 succeed; network drops on s2.
    upsertRow.mockImplementation(async (table, row) => {
      if (table === 'workout_sets' && row.id === s2.id) {
        throw new TypeError('Network request failed');
      }
    });

    await expect(syncNow({ now: 1000 })).resolves.toEqual({ ok: false, offline: true });

    // Simulate app restart by clearing in-memory queue cache (AsyncStorage persists).
    queue.__resetForTests();
    upsertRow.mockReset();
    upsertRow.mockResolvedValue();

    await expect(syncNow({ now: 2000 })).resolves.toEqual({ ok: true });
    expect(upsertRow.mock.calls.map(([t, r]) => `${t}:${r.id}`)).toEqual([`workout_sets:${s2.id}`]);
    expect(await queue.getAll()).toEqual([]);
  });

  it('pulls workouts before workout_sets before personal_records', async () => {
    await syncNow({ now: 1000 });
    const pulledTables = pullRows.mock.calls.map(([table]) => table);
    const wIdx = pulledTables.indexOf('workouts');
    const sIdx = pulledTables.indexOf('workout_sets');
    const pIdx = pulledTables.indexOf('personal_records');
    expect(wIdx).toBeGreaterThanOrEqual(0);
    expect(sIdx).toBeGreaterThan(wIdx);
    expect(pIdx).toBeGreaterThan(sIdx);
  });
});

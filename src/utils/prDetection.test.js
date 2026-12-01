import { detectPersonalRecords, extractSetRecords } from './prDetection';

const T0 = '2026-11-20T10:00:00.000Z';
const T1 = '2026-12-01T10:05:00.000Z';
const T2 = '2026-12-01T10:10:00.000Z';

const makeSet = (overrides = {}) => ({
  id: 'set-1',
  workout_id: 'w-1',
  user_id: 'user-1',
  exercise_id: 'bench',
  reps: 5,
  weight_kg: 100,
  is_warmup: false,
  completed_at: T1,
  deleted_at: null,
  ...overrides,
});

describe('extractSetRecords', () => {
  it('computes all four PR metrics for a working loaded set <= 12 reps', () => {
    expect(extractSetRecords(makeSet({ weight_kg: 100, reps: 5 }))).toEqual({
      max_weight: 100,
      max_reps: 5,
      max_e1rm: 116.67,
      max_volume: 500,
    });
  });

  it('omits max_e1rm above 12 reps and handles bodyweight sets', () => {
    expect(extractSetRecords(makeSet({ weight_kg: 60, reps: 15 }))).toEqual({
      max_weight: 60,
      max_reps: 15,
      max_volume: 900,
    });
    expect(extractSetRecords(makeSet({ weight_kg: 0, reps: 20 }))).toEqual({
      max_reps: 20,
    });
  });

  it('ignores warm-ups, incomplete sets, and deleted sets', () => {
    expect(extractSetRecords(makeSet({ is_warmup: true }))).toEqual({});
    expect(extractSetRecords(makeSet({ completed_at: null }))).toEqual({});
    expect(extractSetRecords(makeSet({ deleted_at: T1 }))).toEqual({});
  });
});

describe('detectPersonalRecords', () => {
  it('creates initial PRs for a new exercise and picks the highest set per type', () => {
    const sets = [
      makeSet({ id: 's1', weight_kg: 80, reps: 10, completed_at: T1 }), // volume 800, e1rm 106.67, reps 10
      makeSet({ id: 's2', weight_kg: 100, reps: 5, completed_at: T2 }), // weight 100, e1rm 116.67, volume 500
      makeSet({ id: 's3', weight_kg: 120, reps: 5, is_warmup: true, completed_at: T2 }), // ignored
    ];

    const { records, broken } = detectPersonalRecords({ sets, existingRecords: {}, userId: 'user-1', now: T2 });
    const byType = Object.fromEntries(records.map((r) => [r.record_type, r]));

    expect(byType.max_weight).toMatchObject({ value: 100, workout_set_id: 's2', achieved_at: T2, created_at: T2 });
    expect(byType.max_reps).toMatchObject({ value: 10, workout_set_id: 's1', achieved_at: T1 });
    expect(byType.max_e1rm).toMatchObject({ value: 116.67, workout_set_id: 's2' });
    expect(byType.max_volume).toMatchObject({ value: 800, workout_set_id: 's1' });
    expect(broken.every((b) => b.previousValue === null)).toBe(true);
  });

  it('only emits records that strictly beat existing PRs and reuses existing row id and created_at', () => {
    const existingRecords = {
      'pr-w': {
        id: 'pr-w',
        user_id: 'user-1',
        exercise_id: 'bench',
        record_type: 'max_weight',
        value: 100,
        created_at: T0,
        deleted_at: null,
      },
      'pr-r': {
        id: 'pr-r',
        user_id: 'user-1',
        exercise_id: 'bench',
        record_type: 'max_reps',
        value: 12,
        created_at: T0,
        deleted_at: null,
      },
      'pr-e': {
        id: 'pr-e',
        user_id: 'user-1',
        exercise_id: 'bench',
        record_type: 'max_e1rm',
        value: 120,
        created_at: T0,
        deleted_at: null,
      },
      'pr-v': {
        id: 'pr-v',
        user_id: 'user-1',
        exercise_id: 'bench',
        record_type: 'max_volume',
        value: 1000,
        created_at: T0,
        deleted_at: null,
      },
    };

    // Equal weight (100) does not beat PR; higher weight (105) beats max_weight + max_e1rm (122.5) only.
    const { records, broken } = detectPersonalRecords({
      sets: [
        makeSet({ id: 's1', weight_kg: 100, reps: 5, completed_at: T1 }),
        makeSet({ id: 's2', weight_kg: 105, reps: 5, completed_at: T2 }),
      ],
      existingRecords,
      userId: 'user-1',
      now: T2,
    });

    expect(records.map((r) => r.record_type).sort()).toEqual(['max_e1rm', 'max_weight']);
    const maxW = records.find((r) => r.record_type === 'max_weight');
    expect(maxW).toMatchObject({ id: 'pr-w', value: 105, created_at: T0, updated_at: T2, deleted_at: null });
    expect(broken.find((b) => b.record.record_type === 'max_weight').previousValue).toBe(100);
  });

  it('reuses the id of a soft-deleted PR row while clearing deleted_at', () => {
    const existingRecords = {
      'pr-old': {
        id: 'pr-old',
        user_id: 'user-1',
        exercise_id: 'bench',
        record_type: 'max_weight',
        value: 200,
        created_at: T0,
        deleted_at: T1,
      },
    };

    const { records, broken } = detectPersonalRecords({
      sets: [makeSet({ id: 's1', weight_kg: 80, reps: 5, completed_at: T2 })],
      existingRecords,
      userId: 'user-1',
      now: T2,
    });

    const maxW = records.find((r) => r.record_type === 'max_weight');
    expect(maxW).toMatchObject({ id: 'pr-old', value: 80, created_at: T0, deleted_at: null });
    expect(broken.find((b) => b.record.record_type === 'max_weight').previousValue).toBeNull();
  });
});

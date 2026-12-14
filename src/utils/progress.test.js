import { e1rmByExercise, recordsByExercise, weekOverview, weeklyVolume } from './progress';

// Local-time dates, so the tests do not depend on the machine's timezone.
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).toISOString();
const NOW = new Date(2026, 11, 13, 12); // Sunday 13 Dec 2026; its week starts Monday 7 Dec

const workout = (id, endedAt, extra = {}) => ({ id, started_at: endedAt, ended_at: endedAt, deleted_at: null, ...extra });
const set = (id, workoutId, exerciseId, weight, reps, extra = {}) => ({
  id,
  workout_id: workoutId,
  exercise_id: exerciseId,
  weight_kg: weight,
  reps,
  is_warmup: false,
  completed_at: '2026-12-01T00:00:00.000Z',
  deleted_at: null,
  ...extra,
});
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));

describe('weeklyVolume', () => {
  it('sums weight × reps per Monday-based week and keeps empty weeks', () => {
    const state = {
      workouts: byId([
        workout('mon', at(2026, 12, 7)),
        workout('sun', at(2026, 12, 13)),
        workout('prevSun', at(2026, 12, 6)),
        workout('old', at(2026, 1, 5)),
      ]),
      sets: byId([
        set('a', 'mon', 'bench', 100, 5),
        set('b', 'sun', 'bench', 60, 10),
        set('c', 'prevSun', 'bench', 50, 10),
        set('d', 'old', 'bench', 999, 10),
      ]),
    };
    expect(weeklyVolume(state, { weeks: 3, now: NOW })).toEqual([
      { weekStart: '2026-11-23', volumeKg: 0, workoutCount: 0 },
      { weekStart: '2026-11-30', volumeKg: 500, workoutCount: 1 },
      { weekStart: '2026-12-07', volumeKg: 1100, workoutCount: 2 },
    ]);
  });

  it('ignores warm-ups, unfinished sets, deleted rows and the workout in progress', () => {
    const day = at(2026, 12, 8);
    const state = {
      workouts: byId([
        workout('w', day),
        workout('active', null, { started_at: day }),
        workout('gone', day, { deleted_at: day }),
      ]),
      sets: byId([
        set('ok', 'w', 'bench', 40, 10),
        set('warm', 'w', 'bench', 20, 10, { is_warmup: true }),
        set('open', 'w', 'bench', 40, 10, { completed_at: null }),
        set('deleted', 'w', 'bench', 40, 10, { deleted_at: day }),
        set('active', 'active', 'bench', 40, 10),
        set('gone', 'gone', 'bench', 40, 10),
        set('orphan', 'missing', 'bench', 40, 10),
      ]),
    };
    expect(weeklyVolume(state, { weeks: 1, now: NOW })).toEqual([
      { weekStart: '2026-12-07', volumeKg: 400, workoutCount: 1 },
    ]);
  });
});

describe('e1rmByExercise', () => {
  it('keeps the best set per day, days oldest first, latest-trained exercise first', () => {
    const state = {
      workouts: byId([workout('w1', at(2026, 12, 1)), workout('w2', at(2026, 12, 8)), workout('w2b', at(2026, 12, 8, 18))]),
      sets: byId([
        set('a', 'w2', 'bench', 90, 10), // 120
        set('b', 'w2b', 'bench', 60, 5), // 70, same day
        set('c', 'w1', 'bench', 60, 10), // 80
        set('d', 'w1', 'squat', 100, 3), // 110
        set('e', 'w2', 'bench', 50, 20), // too many reps for the formula
        set('f', 'w2', 'pushup', 0, 10), // no load
      ]),
    };
    expect(e1rmByExercise(state)).toEqual([
      { exerciseId: 'bench', points: [{ date: '2026-12-01', e1rmKg: 80 }, { date: '2026-12-08', e1rmKg: 120 }] },
      { exerciseId: 'squat', points: [{ date: '2026-12-01', e1rmKg: 110 }] },
    ]);
  });

  it('returns nothing without data', () => {
    expect(e1rmByExercise({ workouts: {}, sets: {} })).toEqual([]);
  });
});

describe('recordsByExercise', () => {
  it('groups live records by exercise, newest achievement first', () => {
    const rec = (id, exercise, type, achieved, extra = {}) => ({
      id,
      exercise_id: exercise,
      record_type: type,
      value: 1,
      achieved_at: achieved,
      deleted_at: null,
      ...extra,
    });
    const rows = byId([
      rec('1', 'bench', 'max_weight', '2026-12-01T00:00:00.000Z'),
      rec('2', 'bench', 'max_reps', '2026-12-05T00:00:00.000Z'),
      rec('3', 'squat', 'max_weight', '2026-12-08T00:00:00.000Z'),
      rec('4', 'curl', 'max_weight', '2026-12-09T00:00:00.000Z', { deleted_at: '2026-12-10T00:00:00.000Z' }),
    ]);
    const groups = recordsByExercise(rows);
    expect(groups.map((g) => g.exerciseId)).toEqual(['squat', 'bench']);
    expect(groups[1].achievedAt).toBe('2026-12-05T00:00:00.000Z');
    expect(Object.keys(groups[1].records)).toEqual(['max_weight', 'max_reps']);
  });
});

describe('weekOverview', () => {
  it('marks trained days from Monday to Sunday and totals the week', () => {
    const state = {
      workouts: byId([
        workout('mon', at(2026, 12, 7)),
        workout('monAgain', at(2026, 12, 7, 18)),
        workout('sun', at(2026, 12, 13)),
        workout('lastWeek', at(2026, 12, 6)),
        workout('active', null, { started_at: at(2026, 12, 9) }),
      ]),
      sets: byId([
        set('a', 'mon', 'bench', 100, 5),
        set('warm', 'mon', 'bench', 40, 10, { is_warmup: true }),
        set('b', 'sun', 'bench', 60, 10),
        set('c', 'lastWeek', 'bench', 50, 10),
      ]),
    };
    const week = weekOverview(state, { now: NOW });
    expect(week).toMatchObject({ workoutCount: 3, setCount: 2, volumeKg: 1100 });
    expect(week.days[0]).toEqual({ date: '2026-12-07', trained: true });
    expect(week.days.map((d) => d.trained)).toEqual([true, false, false, false, false, false, true]);
  });

  it('is all zeros without workouts', () => {
    expect(weekOverview({ workouts: {}, sets: {} }, { now: NOW })).toMatchObject({ workoutCount: 0, setCount: 0, volumeKg: 0 });
  });
});

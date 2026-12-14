import { nextWorkout } from './nextWorkout';

const routine = (id, days, extra = {}) => ({ id, user_id: 'u', name: id, days, updated_at: '2026-12-01', deleted_at: null, ...extra });
const row = (routineId, day, position = 0, extra = {}) => ({
  id: `${routineId}-${day}-${position}`,
  routine_id: routineId,
  exercise_id: `ex-${day}-${position}`,
  day_index: day,
  position,
  deleted_at: null,
  ...extra,
});
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
const done = (routineId, day) => ({ routine_id: routineId, routine_day_index: day });

const ppl = routine('ppl', ['Push', 'Pull', 'Legs']);
const state = {
  routines: byId([ppl]),
  routineExercises: byId([row('ppl', 0, 1), row('ppl', 0, 0), row('ppl', 1), row('ppl', 2)]),
};

describe('nextWorkout', () => {
  it('starts with day one, exercises in order', () => {
    const plan = nextWorkout(state, []);
    expect(plan).toMatchObject({ routine: ppl, dayIndex: 0, dayName: 'Push' });
    expect(plan.items.map((i) => i.exercise_id)).toEqual(['ex-0-0', 'ex-0-1']);
  });

  it('moves to the day after the last one and wraps round', () => {
    expect(nextWorkout(state, [done('ppl', 0), done('ppl', 2)]).dayName).toBe('Pull');
    expect(nextWorkout(state, [done('ppl', 2)]).dayName).toBe('Push');
  });

  it('ignores quick workouts and workouts of deleted routines', () => {
    const history = [done(null, null), done('gone', 1), done('ppl', 1)];
    const withDeleted = { ...state, routines: { ...state.routines, gone: routine('gone', ['A'], { deleted_at: 'x' }) } };
    expect(nextWorkout(withDeleted, history).dayName).toBe('Legs');
  });

  it('skips days without exercises', () => {
    const routineExercises = byId([row('ppl', 0), row('ppl', 1, 0, { deleted_at: 'x' }), row('ppl', 2)]);
    expect(nextWorkout({ ...state, routineExercises }, [done('ppl', 0)]).dayName).toBe('Legs');
  });

  it('copes with a routine that lost days since it was last used', () => {
    expect(nextWorkout(state, [done('ppl', 6)])).toMatchObject({ dayIndex: 1 });
  });

  it('keeps following a starter routine the user trained with, but never suggests one unasked', () => {
    const starter = { routines: byId([routine('fb', ['Full Body'], { user_id: null })]), routineExercises: byId([row('fb', 0)]) };
    expect(nextWorkout(starter, [done('fb', 0)])).toMatchObject({ dayName: 'Full Body' });
    expect(nextWorkout(starter, [])).toBeNull();
  });

  it('falls back to the most recently edited routine that has exercises', () => {
    const routines = byId([
      ppl,
      routine('empty', ['A'], { updated_at: '2026-12-09' }),
      routine('newer', ['B'], { updated_at: '2026-12-05' }),
    ]);
    const routineExercises = { ...state.routineExercises, ...byId([row('newer', 0)]) };
    expect(nextWorkout({ routines, routineExercises }, []).routine.id).toBe('newer');
    expect(nextWorkout({ routines, routineExercises }, [done('empty', 0)]).routine.id).toBe('newer');
  });

  it('returns null with no data', () => {
    expect(nextWorkout({ routines: {}, routineExercises: {} }, [])).toBeNull();
  });
});

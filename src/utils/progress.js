import { addDays, startOfWeekKey, toDateKey } from './date';
import { setE1rm } from './oneRepMax';
import { extractWorkoutDays } from './streaks';

// Derived numbers for the Progress and Home screens. Pure functions over the workout store's raw maps
// ({ workouts, sets, personalRecords }), so they are cheap to test and to memoize.

const round2 = (n) => Math.round(n * 100) / 100;

const isFinished = (w) => Boolean(w && w.ended_at && !w.deleted_at);

/** Completed working sets (no warm-ups) of finished workouts, each with its workout. */
function workingSets({ workouts, sets }) {
  const out = [];
  for (const set of Object.values(sets ?? {})) {
    const workout = workouts?.[set.workout_id];
    if (isFinished(workout) && !set.deleted_at && set.completed_at && !set.is_warmup) out.push({ set, workout });
  }
  return out;
}

/**
 * Training volume (Σ weight × reps, kg) for the last `weeks` calendar weeks, oldest first.
 * Weeks without training are included as 0, so gaps stay visible in the chart.
 */
export function weeklyVolume(state, { weeks = 8, now = new Date(), weekStartsOn = 1 } = {}) {
  const thisWeek = startOfWeekKey(now, weekStartsOn);
  const buckets = new Map();
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const weekStart = addDays(thisWeek, -7 * i);
    buckets.set(weekStart, { weekStart, volumeKg: 0, workoutCount: 0 });
  }
  // Same day rule as the streaks: a workout belongs to the day it was finished.
  const bucketOf = (workout) => buckets.get(startOfWeekKey(workout.ended_at, weekStartsOn));

  for (const workout of Object.values(state.workouts ?? {})) {
    const bucket = isFinished(workout) ? bucketOf(workout) : null;
    if (bucket) bucket.workoutCount += 1;
  }
  for (const { set, workout } of workingSets(state)) {
    const bucket = bucketOf(workout);
    if (bucket) bucket.volumeKg += (Number(set.weight_kg) || 0) * (Number(set.reps) || 0);
  }
  return [...buckets.values()].map((b) => ({ ...b, volumeKg: round2(b.volumeKg) }));
}

/**
 * The current calendar week: its seven days ({ date, trained }), and totals for the workouts
 * finished in it. Sets and volume leave out warm-ups.
 */
export function weekOverview(state, { now = new Date(), weekStartsOn = 1 } = {}) {
  const [{ weekStart, workoutCount, volumeKg }] = weeklyVolume(state, { weeks: 1, now, weekStartsOn });
  const trainedDays = new Set(extractWorkoutDays(state.workouts));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    return { date, trained: trainedDays.has(date) };
  });
  const setCount = workingSets(state).filter(
    ({ workout }) => startOfWeekKey(workout.ended_at, weekStartsOn) === weekStart
  ).length;
  return { days, workoutCount, setCount, volumeKg };
}

/**
 * Best estimated 1RM per training day for every exercise that has one, most recently trained first:
 * [{ exerciseId, points: [{ date, e1rmKg }] }] with points oldest first.
 */
export function e1rmByExercise(state) {
  const byExercise = new Map();
  for (const { set, workout } of workingSets(state)) {
    const e1rmKg = setE1rm(set);
    if (e1rmKg === null) continue;
    const date = toDateKey(workout.ended_at);
    const days = byExercise.get(set.exercise_id) ?? new Map();
    days.set(date, Math.max(days.get(date) ?? 0, e1rmKg));
    byExercise.set(set.exercise_id, days);
  }
  const lastDate = (entry) => entry.points[entry.points.length - 1].date;
  return [...byExercise.entries()]
    .map(([exerciseId, days]) => ({
      exerciseId,
      points: [...days.entries()]
        .map(([date, e1rmKg]) => ({ date, e1rmKg }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    }))
    .sort((a, b) => lastDate(b).localeCompare(lastDate(a)) || a.exerciseId.localeCompare(b.exerciseId));
}

/** Personal records grouped by exercise, newest achievement first: [{ exerciseId, achievedAt, records }]. */
export function recordsByExercise(personalRecords) {
  const groups = new Map();
  for (const r of Object.values(personalRecords ?? {})) {
    if (r.deleted_at) continue;
    const group = groups.get(r.exercise_id) ?? { exerciseId: r.exercise_id, achievedAt: '', records: {} };
    group.records[r.record_type] = r;
    if ((r.achieved_at ?? '') > group.achievedAt) group.achievedAt = r.achieved_at;
    groups.set(r.exercise_id, group);
  }
  return [...groups.values()].sort(
    (a, b) => b.achievedAt.localeCompare(a.achievedAt) || a.exerciseId.localeCompare(b.exerciseId)
  );
}

import { addDays, diffDays, startOfWeekKey, toDateKey, todayKey } from './date';

function clampWeeklyTarget(target) {
  const n = Math.round(Number(target) || 0);
  return Math.min(7, Math.max(1, n || 3));
}

function asArray(workouts) {
  if (!workouts) return [];
  return Array.isArray(workouts) ? workouts : Object.values(workouts);
}

/** Sorted unique YYYY-MM-DD keys for completed, non-deleted workouts. */
export function extractWorkoutDays(workouts) {
  const days = new Set();
  for (const w of asArray(workouts)) {
    if (!w || w.deleted_at || !w.ended_at) continue;
    const key = toDateKey(w.ended_at);
    if (key) days.add(key);
  }
  return [...days].sort();
}

/**
 * Consecutive calendar days with at least one completed workout.
 * Current streak stays alive if the most recent workout was today or yesterday.
 */
export function computeDailyStreak(workouts, { now = new Date() } = {}) {
  const days = extractWorkoutDays(workouts);
  if (days.length === 0) return { current: 0, longest: 0 };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i += 1) {
    if (diffDays(days[i - 1], days[i]) === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const today = todayKey(now);
  const yesterday = addDays(today, -1);
  const lastDay = days[days.length - 1];
  const current = lastDay === today || lastDay === yesterday ? run : 0;
  return { current, longest };
}

/**
 * Consecutive weeks meeting the user's weekly workout-day target (1..7).
 * Distinct workout days are counted per week; the current week extends the streak once met,
 * and does not break the streak before the week ends.
 */
export function computeWeeklyStreak(workouts, weeklyTarget = 3, { now = new Date(), weekStartsOn = 1 } = {}) {
  const target = clampWeeklyTarget(weeklyTarget);
  const days = extractWorkoutDays(workouts);
  const currentWeek = startOfWeekKey(now, weekStartsOn);

  const countsByWeek = new Map();
  for (const day of days) {
    const week = startOfWeekKey(day, weekStartsOn);
    if (week) countsByWeek.set(week, (countsByWeek.get(week) ?? 0) + 1);
  }

  const thisWeekCount = countsByWeek.get(currentWeek) ?? 0;
  const hitWeeks = [...countsByWeek.entries()]
    .filter(([, count]) => count >= target)
    .map(([week]) => week)
    .sort();

  if (hitWeeks.length === 0) {
    return { currentWeeks: 0, longestWeeks: 0, thisWeekCount, target };
  }

  let longestWeeks = 1;
  let run = 1;
  for (let i = 1; i < hitWeeks.length; i += 1) {
    if (diffDays(hitWeeks[i - 1], hitWeeks[i]) === 7) {
      run += 1;
      if (run > longestWeeks) longestWeeks = run;
    } else {
      run = 1;
    }
  }

  const prevWeek = addDays(currentWeek, -7);
  const lastHit = hitWeeks[hitWeeks.length - 1];
  const currentWeeks = lastHit === currentWeek || lastHit === prevWeek ? run : 0;
  return { currentWeeks, longestWeeks, thisWeekCount, target };
}

/** Combined daily + weekly streak summary from a workout collection. */
export function computeStreaks(workouts, { weeklyTarget = 3, now = new Date(), weekStartsOn = 1 } = {}) {
  const list = asArray(workouts).filter((w) => w && !w.deleted_at && w.ended_at);
  const days = extractWorkoutDays(list);
  return {
    daily: computeDailyStreak(list, { now }),
    weekly: computeWeeklyStreak(list, weeklyTarget, { now, weekStartsOn }),
    totalCompletedWorkouts: list.length,
    lastWorkoutDay: days[days.length - 1] ?? null,
  };
}

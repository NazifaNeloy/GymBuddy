const isLive = (row) => Boolean(row && !row.deleted_at);

/** The first day at or after `from` (wrapping round) that has exercises, or null. */
function planFrom(routine, rows, from) {
  const days = routine.days ?? [];
  for (let i = 0; i < days.length; i += 1) {
    const dayIndex = (from + i) % days.length;
    const items = rows
      .filter((r) => isLive(r) && r.routine_id === routine.id && r.day_index === dayIndex)
      .sort((a, b) => a.position - b.position);
    if (items.length > 0) return { routine, dayIndex, dayName: days[dayIndex], items };
  }
  return null;
}

/**
 * What to train next: { routine, dayIndex, dayName, items } or null.
 *
 * Routines have no weekdays, so their days rotate: next is the day after the last finished routine
 * workout. Quick workouts don't move the rotation. Before the first routine workout it is day one
 * of the user's most recently edited routine.
 * `history` is the finished workouts, newest first (selectHistory).
 */
export function nextWorkout({ routines, routineExercises }, history) {
  const rows = Object.values(routineExercises ?? {});

  const last = history.find((w) => isLive(routines?.[w.routine_id]));
  const continued = last && planFrom(routines[last.routine_id], rows, (last.routine_day_index ?? -1) + 1);
  if (continued) return continued;

  const own = Object.values(routines ?? {})
    .filter((r) => isLive(r) && r.user_id)
    .sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  for (const routine of own) {
    const plan = planFrom(routine, rows, 0);
    if (plan) return plan;
  }
  return null;
}

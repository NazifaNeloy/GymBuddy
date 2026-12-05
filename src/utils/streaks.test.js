import { computeDailyStreak, computeStreaks, computeWeeklyStreak, extractWorkoutDays } from './streaks';

const workout = (id, day, { deleted = false, unfinished = false } = {}) => ({
  id,
  started_at: `${day}T10:00:00`,
  ended_at: unfinished ? null : `${day}T11:00:00`,
  deleted_at: deleted ? `${day}T12:00:00` : null,
});

describe('streaks', () => {
  const now = new Date(2026, 11, 1, 18, 0); // 2026-12-01 (Tuesday)

  it('extracts unique sorted days ignoring deleted and unfinished workouts', () => {
    const days = extractWorkoutDays([
      workout('1', '2026-11-29'),
      workout('2', '2026-11-29'),
      workout('3', '2026-11-30', { deleted: true }),
      workout('4', '2026-12-01', { unfinished: true }),
      workout('5', '2026-11-27'),
    ]);
    expect(days).toEqual(['2026-11-27', '2026-11-29']);
  });

  it('computes current and longest daily streaks (keeps streak alive until end of next day)', () => {
    const active = [
      workout('1', '2026-11-20'),
      workout('2', '2026-11-21'),
      workout('3', '2026-11-22'),
      workout('4', '2026-11-23'),
      // gap
      workout('5', '2026-11-29'),
      workout('6', '2026-11-30'), // yesterday relative to 2026-12-01
    ];
    expect(computeDailyStreak(active, { now })).toEqual({ current: 2, longest: 4 });

    const withToday = [...active, workout('7', '2026-12-01')];
    expect(computeDailyStreak(withToday, { now })).toEqual({ current: 3, longest: 4 });

    const broken = [workout('1', '2026-11-28'), workout('2', '2026-11-29')];
    expect(computeDailyStreak(broken, { now })).toEqual({ current: 0, longest: 2 });

    expect(computeDailyStreak([], { now })).toEqual({ current: 0, longest: 0 });
  });

  it('computes weekly target streaks across consecutive weeks', () => {
    // 2026-12-01 is week of 2026-11-30.
    // Previous two weeks: 2026-11-16 (3 days), 2026-11-23 (3 days).
    const rows = [
      workout('1', '2026-11-16'),
      workout('2', '2026-11-18'),
      workout('3', '2026-11-20'),
      workout('4', '2026-11-23'),
      workout('5', '2026-11-25'),
      workout('6', '2026-11-27'),
      workout('7', '2026-11-30'), // 1 day so far this week
      workout('8', '2026-11-30'), // second workout same day does not double-count
    ];
    expect(computeWeeklyStreak(rows, 3, { now })).toEqual({
      currentWeeks: 2,
      longestWeeks: 2,
      thisWeekCount: 1,
      target: 3,
    });

    const hitThisWeek = [...rows, workout('9', '2026-12-01'), workout('10', '2026-12-02')];
    expect(computeWeeklyStreak(hitThisWeek, 3, { now })).toEqual({
      currentWeeks: 3,
      longestWeeks: 3,
      thisWeekCount: 3,
      target: 3,
    });
  });

  it('returns combined streak summary from a workout map', () => {
    const map = {
      w1: workout('w1', '2026-11-30'),
      w2: workout('w2', '2026-12-01'),
    };
    expect(computeStreaks(map, { weeklyTarget: 2, now })).toEqual({
      daily: { current: 2, longest: 2 },
      weekly: { currentWeeks: 1, longestWeeks: 1, thisWeekCount: 2, target: 2 },
      totalCompletedWorkouts: 2,
      lastWorkoutDay: '2026-12-01',
    });
  });
});

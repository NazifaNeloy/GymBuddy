import { addDays, diffDays, startOfWeekKey } from './date';

const DAY_VIEW_MAX_SPAN = 14; // days
const MAX_DAYS = 10;
const MAX_WEEKS = 10;

/**
 * Points for the body-weight chart from selectWeightSeries() ([{ date, weightKg }], oldest first).
 *
 * Body weight swings by a kilo or more within a day or two, so once the log covers more than two
 * weeks the chart shows weekly averages. Before that it shows the days themselves.
 * `slot` is the position on the time axis: weeks without an entry leave a gap, not a fake point.
 *
 * Returns { mode: 'day' | 'week', slots, points: [{ date, weightKg, slot }] }.
 */
export function weightTrend(series) {
  if (!series.length) return { mode: 'day', slots: 0, points: [] };
  const last = series[series.length - 1].date;

  if (diffDays(series[0].date, last) <= DAY_VIEW_MAX_SPAN) {
    const points = series.slice(-MAX_DAYS).map((p, slot) => ({ ...p, slot }));
    return { mode: 'day', slots: points.length, points };
  }

  const firstWeekShown = addDays(startOfWeekKey(last), -7 * (MAX_WEEKS - 1));
  const weeks = new Map();
  for (const { date, weightKg } of series) {
    const week = startOfWeekKey(date);
    if (week < firstWeekShown) continue;
    const w = weeks.get(week) ?? { sum: 0, count: 0 };
    weeks.set(week, { sum: w.sum + weightKg, count: w.count + 1 });
  }
  const start = [...weeks.keys()][0];
  const points = [...weeks.entries()].map(([date, { sum, count }]) => ({
    date,
    weightKg: sum / count,
    slot: diffDays(start, date) / 7,
  }));
  return { mode: 'week', slots: points[points.length - 1].slot + 1, points };
}

/**
 * Change over the last `days`: the latest weight against the oldest one in that window.
 * Returns { changeKg, since } or null when there is nothing to compare with.
 */
export function weightChange(series, days = 30) {
  const latest = series[series.length - 1];
  if (!latest) return null;
  const from = addDays(latest.date, -days);
  const first = series.find((p) => p.date >= from);
  return first.date === latest.date ? null : { changeKg: latest.weightKg - first.weightKg, since: first.date };
}

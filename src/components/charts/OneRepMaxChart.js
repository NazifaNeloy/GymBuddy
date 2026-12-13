import { formatDate, formatDayMonth } from '../../utils/date';
import { toDisplayWeight } from '../../utils/units';
import { TrendChart } from './TrendChart';

export const MAX_POINTS = 10; // keeps touch columns at least 24 dp wide on common phones

/**
 * Estimated 1RM trend for one exercise. points: [{ date, e1rmKg }], oldest first.
 * Give it key={exerciseId} so the selected point resets when the exercise changes.
 */
export function OneRepMaxChart({ points, unit = 'kg', title = 'Estimated 1RM', testID = 'e1rm-chart' }) {
  const days = points.slice(-MAX_POINTS);
  return (
    <TrendChart
      testID={testID}
      title={title}
      subtitle={
        days.length === 1
          ? 'Train this exercise again to see a trend'
          : `Best set on each of your last ${days.length} training days`
      }
      unit={unit}
      points={days.map((d) => ({
        key: d.date,
        value: toDisplayWeight(d.e1rmKg, unit),
        label: formatDayMonth(d.date),
        name: formatDate(d.date),
      }))}
    />
  );
}

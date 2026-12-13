import { formatDate, formatDayMonth } from '../../utils/date';
import { toBodyWeight } from '../../utils/units';
import { weightTrend } from '../../utils/weightTrend';
import { TrendChart } from './TrendChart';

/** Body-weight trend. series: selectWeightSeries() rows; must not be empty. */
export function WeightChart({ series, unit = 'kg', testID = 'weight-chart' }) {
  const { mode, slots, points } = weightTrend(series);
  const weekly = mode === 'week';
  let subtitle = 'Your last entries';
  if (weekly) subtitle = 'Weekly averages, so daily ups and downs even out';
  else if (points.length === 1) subtitle = 'Log again on another day to see a trend';

  return (
    <TrendChart
      key={mode}
      testID={testID}
      title="Body weight"
      subtitle={subtitle}
      unit={unit}
      slots={slots}
      points={points.map((p) => ({
        key: p.date,
        slot: p.slot,
        value: toBodyWeight(p.weightKg, unit),
        label: formatDayMonth(p.date),
        name: weekly ? `Week of ${formatDate(p.date)}` : formatDate(p.date),
      }))}
    />
  );
}

import { useState } from 'react';
import { LineChart } from 'react-native-gifted-charts';
import { useTheme } from '../../theme/ThemeProvider';
import { formatTicks, niceAxis } from '../../utils/chartScale';
import { formatDayMonth } from '../../utils/date';
import { formatNumber } from '../../utils/format';
import { toDisplayWeight } from '../../utils/units';
import { ChartCard } from './ChartCard';
import { axisProps, Y_LABEL_WIDTH } from './chartLayout';
import { Plot } from './Plot';

export const MAX_POINTS = 10; // keeps touch columns at least 24 dp wide on small phones
const EDGE = 20; // room for the first and last dot and their labels

/**
 * Estimated 1RM trend for one exercise. points: [{ date, e1rmKg }], oldest first.
 * Give it key={exerciseId} so the selected point resets when the exercise changes.
 */
export function OneRepMaxChart({ points, unit = 'kg', title = 'Estimated 1RM', testID = 'e1rm-chart' }) {
  const theme = useTheme();
  const { colors } = theme;
  const [picked, setPicked] = useState(null);

  const days = points.slice(-MAX_POINTS).map((p) => ({ date: p.date, value: toDisplayWeight(p.e1rmKg, unit) }));
  const last = days.length - 1;
  const index = picked !== null && picked <= last ? picked : last;
  const values = days.map((d) => d.value);
  const axis = niceAxis(Math.min(...values), Math.max(...values));
  const text = (value) => `${formatNumber(value)} ${unit}`;

  // Change since the first point shown, so the number explains the slope of the line.
  const change = Math.round((days[index].value - days[0].value) * 100) / 100;
  const since =
    index === 0 ? '' : ` · ${change > 0 ? '+' : change < 0 ? '−' : '±'}${text(Math.abs(change))} since ${formatDayMonth(days[0].date)}`;

  return (
    <ChartCard
      testID={testID}
      title={title}
      subtitle={
        days.length === 1
          ? 'Train this exercise again to see a trend'
          : `Best set on each of your last ${days.length} training days`
      }
      value={text(days[index].value)}
      detail={`${formatDayMonth(days[index].date)}${since}`}
      rows={days.map((d) => ({ key: d.date, label: formatDayMonth(d.date), value: text(d.value) })).reverse()}
    >
      {(width) => {
        const plot = width - Y_LABEL_WIDTH;
        const inner = plot - EDGE * 2;
        const spacing = last > 0 ? inner / last : inner;
        return (
          <Plot
            testID={testID}
            slot={Math.min(spacing, inner)}
            index={index}
            onPick={setPicked}
            summary={`Line chart of ${title}. First ${text(days[0].value)}, latest ${text(days[last].value)}, best ${text(Math.max(...values))}.`}
            points={days.map((d, i) => ({
              key: d.date,
              x: Y_LABEL_WIDTH + EDGE + spacing * i,
              label: formatDayMonth(d.date),
              name: `${formatDayMonth(d.date)}, ${text(d.value)}`,
            }))}
          >
            <LineChart
              {...axisProps(theme, axis, formatTicks(axis.ticks))}
              yAxisOffset={axis.offset}
              width={plot}
              data={days.map((d, i) => ({ value: d.value, dataPointRadius: i === index ? 7 : 4 }))}
              spacing={spacing}
              initialSpacing={EDGE}
              color={colors.chart}
              thickness={2}
              dataPointsColor={colors.chart}
            />
          </Plot>
        );
      }}
    </ChartCard>
  );
}

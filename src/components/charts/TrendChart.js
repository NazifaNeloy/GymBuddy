import { useState } from 'react';
import { LineChart } from 'react-native-gifted-charts';
import { useTheme } from '../../theme/ThemeProvider';
import { formatTicks, niceAxis } from '../../utils/chartScale';
import { formatNumber } from '../../utils/format';
import { ChartCard } from './ChartCard';
import { axisProps, Y_LABEL_WIDTH } from './chartLayout';
import { Plot } from './Plot';

const EDGE = 20; // room for the first and last dot and their labels

/** '+2.5 kg', '−2.5 kg' or 'No change'. `change` is already in the display unit. */
export function formatChange(change, unit) {
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return 'No change';
  return `${rounded > 0 ? '+' : '−'}${formatNumber(Math.abs(rounded))} ${unit}`;
}

/**
 * One value over time. points: [{ key, value, label, name, slot? }], oldest first, value in the
 * display unit. label = short axis text, name = full text for the readout and the table.
 * slot places a point on an evenly spaced time axis of `slots` positions (default: one per point).
 */
export function TrendChart({ points, slots = points.length, unit, title, subtitle, testID }) {
  const theme = useTheme();
  const { colors } = theme;
  const [picked, setPicked] = useState(null);

  const last = points.length - 1;
  const index = picked !== null && picked <= last ? picked : last;
  const selected = points[index];
  const slotOf = (i) => points[i].slot ?? i;
  const values = points.map((p) => p.value);
  const axis = niceAxis(Math.min(...values), Math.max(...values));
  const text = (value) => `${formatNumber(value)} ${unit}`;
  // Change since the first point shown, so the number explains the slope of the line.
  const since = index === 0 ? '' : ` · ${formatChange(selected.value - points[0].value, unit)} since ${points[0].label}`;

  return (
    <ChartCard
      testID={testID}
      title={title}
      subtitle={subtitle}
      value={text(selected.value)}
      detail={`${selected.name}${since}`}
      rows={points.map((p) => ({ key: p.key, label: p.name, value: text(p.value) })).reverse()}
    >
      {(width) => {
        const plot = width - Y_LABEL_WIDTH;
        const inner = plot - EDGE * 2;
        const step = slots > 1 ? inner / (slots - 1) : inner;
        return (
          <Plot
            testID={testID}
            slot={step}
            index={index}
            onPick={setPicked}
            summary={`Line chart of ${title}. First ${text(values[0])}, latest ${text(values[last])}, highest ${text(Math.max(...values))}, lowest ${text(Math.min(...values))}.`}
            points={points.map((p, i) => ({
              key: p.key,
              x: Y_LABEL_WIDTH + EDGE + step * slotOf(i),
              label: p.label,
              name: `${p.name}, ${text(p.value)}`,
            }))}
          >
            <LineChart
              {...axisProps(theme, axis, formatTicks(axis.ticks))}
              yAxisOffset={axis.offset}
              width={plot}
              data={points.map((p, i) => ({
                value: p.value,
                dataPointRadius: i === index ? 7 : 4,
                spacing: i < last ? step * (slotOf(i + 1) - slotOf(i)) : step,
              }))}
              spacing={step}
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

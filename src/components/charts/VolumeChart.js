import { useState } from 'react';
import { BarChart } from 'react-native-gifted-charts';
import { useTheme } from '../../theme/ThemeProvider';
import { formatTicks, niceAxis } from '../../utils/chartScale';
import { formatDayMonth } from '../../utils/date';
import { formatThousands, plural } from '../../utils/format';
import { kgToLb } from '../../utils/units';
import { ChartCard } from './ChartCard';
import { axisProps, Y_LABEL_WIDTH } from './chartLayout';
import { Plot } from './Plot';

const MAX_BAR_WIDTH = 24;

/** Weekly training volume. data: weeklyVolume() rows, oldest first. Tap a bar to read that week. */
export function VolumeChart({ data, unit = 'kg', testID = 'volume-chart' }) {
  const theme = useTheme();
  const [picked, setPicked] = useState(null);

  const weeks = data.map((w) => ({ ...w, volume: Math.round(unit === 'lb' ? kgToLb(w.volumeKg) : w.volumeKg) }));
  const last = weeks.length - 1;
  const index = picked !== null && picked <= last ? picked : last;
  const selected = weeks[index];

  const weekName = (i) => (i === last ? 'This week' : `Week of ${formatDayMonth(weeks[i].weekStart)}`);
  const text = (w) => `${formatThousands(w.volume)} ${unit}`;
  const best = Math.max(...weeks.map((w) => w.volume));
  const axis = niceAxis(0, best, { includeZero: true });

  return (
    <ChartCard
      testID={testID}
      title="Weekly volume"
      subtitle={`Weight × reps, last ${weeks.length} weeks (warm-ups not counted)`}
      value={text(selected)}
      detail={`${weekName(index)} · ${plural(selected.workoutCount, 'workout')}`}
      rows={weeks
        .map((w, i) => ({
          key: w.weekStart,
          label: `${weekName(i)} · ${plural(w.workoutCount, 'workout')}`,
          value: text(w),
        }))
        .reverse()}
    >
      {(width) => {
        const plot = width - Y_LABEL_WIDTH;
        const slot = plot / weeks.length;
        const barWidth = Math.min(MAX_BAR_WIDTH, Math.floor(slot * 0.6));
        const spacing = slot - barWidth;
        return (
          <Plot
            testID={testID}
            slot={slot}
            index={index}
            onPick={setPicked}
            summary={`Bar chart of weekly volume. This week ${text(weeks[last])}. Highest week ${formatThousands(best)} ${unit}.`}
            points={weeks.map((w, i) => ({
              key: w.weekStart,
              x: Y_LABEL_WIDTH + slot * (i + 0.5),
              label: formatDayMonth(w.weekStart),
              name: `${weekName(i)}, ${text(w)}`,
            }))}
          >
            <BarChart
              {...axisProps(theme, axis, formatTicks(axis.ticks))}
              width={plot}
              data={weeks.map((w) => ({ value: w.volume }))}
              barWidth={barWidth}
              spacing={spacing}
              initialSpacing={spacing / 4} // half the lead-in: the library adds it twice for bars
              frontColor={theme.colors.chart}
              barBorderTopLeftRadius={4}
              barBorderTopRightRadius={4}
              highlightEnabled
              highlightedBarIndex={index}
              lowlightOpacity={0.5}
              disablePress
            />
          </Plot>
        );
      }}
    </ChartCard>
  );
}

import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { formatDayMonth } from '../../utils/date';
import { formatThousands, plural } from '../../utils/format';
import { formatWeight, kgToLb } from '../../utils/units';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';

const withReps = (text, reps) => (reps ? `${text} × ${reps}` : text);

/** [label, text] for each record the exercise has, in a fixed order. */
function recordLines(records, unit) {
  const { max_weight: weight, max_e1rm: e1rm, max_reps: reps, max_volume: volume } = records;
  const lines = [];
  if (weight) lines.push(['Heaviest set', withReps(formatWeight(weight.value, unit), weight.reps)]);
  if (e1rm) lines.push(['Estimated 1RM', formatWeight(e1rm.value, unit)]);
  if (reps) lines.push(['Most reps', plural(Number(reps.value), 'rep')]);
  if (volume) {
    const total = unit === 'lb' ? kgToLb(Number(volume.value)) : volume.value;
    lines.push(['Best set volume', `${formatThousands(total)} ${unit}`]);
  }
  return lines;
}

/** Personal records of one exercise. */
export function RecordCard({ name, achievedAt, records, unit = 'kg', testID }) {
  const theme = useTheme();
  return (
    <Card testID={testID}>
      <AppText variant="label">{name}</AppText>
      <AppText variant="caption" color="textMuted" style={{ marginBottom: theme.spacing.sm }}>
        Last record {formatDayMonth(achievedAt)}
      </AppText>
      {recordLines(records, unit).map(([label, text]) => (
        <View
          key={label}
          accessible
          accessibilityLabel={`${label}: ${text}`}
          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: theme.spacing.xxs }}
        >
          <AppText variant="caption" color="textMuted">
            {label}
          </AppText>
          <AppText variant="label">{text}</AppText>
        </View>
      ))}
    </Card>
  );
}

import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { formatDate } from '../../utils/date';
import { RECORD_ORDER, describeRecord, recordLabel } from '../../utils/setText';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';

/** [label, text] for each record the exercise has, in a fixed order. */
const recordLines = (records, unit) =>
  RECORD_ORDER.filter((type) => records[type]).map((type) => [
    recordLabel(type),
    describeRecord(type, records[type].value, unit, records[type].reps),
  ]);

/** Personal records of one exercise. */
export function RecordCard({ name, achievedAt, records, unit = 'kg', testID }) {
  const theme = useTheme();
  return (
    <Card testID={testID}>
      <AppText variant="label">{name}</AppText>
      <AppText variant="caption" color="textMuted" style={{ marginBottom: theme.spacing.sm }}>
        Last record {formatDate(achievedAt)}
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

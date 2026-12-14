import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { formatWeekday } from '../../utils/date';
import { formatThousands } from '../../utils/format';
import { formatVolume } from '../../utils/units';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';

const DOT = 32;

function DayDot({ date, trained, isToday }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <AppText variant="caption" color={isToday ? 'text' : 'textMuted'} style={{ marginBottom: spacing.xs }}>
        {formatWeekday(date)[0]}
      </AppText>
      <View
        style={{
          width: DOT,
          height: DOT,
          borderRadius: DOT / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: trained ? colors.success : colors.surfaceAlt,
          borderWidth: isToday ? 2 : 0,
          borderColor: trained ? colors.text : colors.primary,
        }}
      >
        {trained ? (
          <AppText variant="label" color="onPrimary">
            ✓
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

function Total({ label, value, testID }) {
  return (
    <View style={{ flex: 1 }}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <AppText variant="heading" testID={testID}>
        {value}
      </AppText>
    </View>
  );
}

/** This week at a glance: days trained against the goal, then totals. `week` is from weekOverview. */
export function WeekCard({ week, target, today, unit = 'kg', style }) {
  const theme = useTheme();
  const trained = week.days.filter((d) => d.trained);
  const goal = trained.length >= target ? 'Weekly goal reached' : `${trained.length} of ${target} days`;
  const spoken = trained.length
    ? `Trained on ${trained.map((d) => formatWeekday(d.date)).join(', ')}`
    : 'No workouts yet this week';

  return (
    <Card style={style} testID="week-card">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <AppText variant="heading" accessibilityRole="header">
          This week
        </AppText>
        <AppText variant="label" color={trained.length >= target ? 'success' : 'textMuted'} testID="week-goal">
          {goal}
        </AppText>
      </View>
      <View
        accessible
        accessibilityLabel={spoken}
        style={{ flexDirection: 'row', marginTop: theme.spacing.md, marginBottom: theme.spacing.lg }}
        testID="week-days"
      >
        {week.days.map((d) => (
          <DayDot key={d.date} date={d.date} trained={d.trained} isToday={d.date === today} />
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        <Total label="Workouts" value={String(week.workoutCount)} testID="week-workouts" />
        <Total label="Sets" value={formatThousands(week.setCount)} testID="week-sets" />
        <Total label="Volume" value={formatVolume(week.volumeKg, unit)} testID="week-volume" />
      </View>
    </Card>
  );
}

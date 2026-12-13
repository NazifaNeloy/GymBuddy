import { useMemo } from 'react';
import { selectLatestWeight, useBodyStatsStore } from '../../store/bodyStatsStore';
import { useSetting } from '../../store/settingsStore';
import { useTheme } from '../../theme/ThemeProvider';
import { formatDate } from '../../utils/date';
import { formatBodyWeight } from '../../utils/units';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';

/** Entry point to Body stats from the Progress tab, with the latest weight at a glance. */
export function BodyStatsLink({ onPress, style }) {
  const theme = useTheme();
  const entries = useBodyStatsStore((s) => s.entries);
  const unit = useSetting('unit_system');
  const latest = useMemo(() => selectLatestWeight({ entries }), [entries]);
  const summary = latest
    ? `${formatBodyWeight(latest.weightKg, unit)} on ${formatDate(latest.date)}`
    : 'Log your weight and private progress photos';

  return (
    <Card onPress={onPress} accessibilityLabel={`Body stats. ${summary}`} testID="open-body-stats" style={style}>
      <AppText variant="heading">Body stats</AppText>
      <AppText color="textMuted">{summary}</AppText>
      <AppText variant="label" color="primary" style={{ marginTop: theme.spacing.xs }}>
        Open →
      </AppText>
    </Card>
  );
}

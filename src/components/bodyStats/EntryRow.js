import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { formatDate } from '../../utils/date';
import { formatNumber } from '../../utils/format';
import { formatBodyWeight } from '../../utils/units';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';

/** One line of the body stats log. Opens the entry for editing. */
export function EntryRow({ entry, unit, onPress }) {
  const theme = useTheme();
  const parts = [];
  if (entry.weight_kg !== null) parts.push(formatBodyWeight(entry.weight_kg, unit));
  if (entry.body_fat_pct !== null) parts.push(`${formatNumber(entry.body_fat_pct)}% fat`);
  if (entry.photo_path) parts.push('Photo');
  const values = parts.join(' · ');
  const date = formatDate(entry.measured_on);

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${date}: ${values}`}
      accessibilityHint="Opens this entry for editing"
      testID={`entry-${entry.id}`}
      style={{ padding: theme.spacing.md, marginBottom: theme.spacing.sm }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        <AppText variant="caption" color="textMuted">
          {date}
        </AppText>
        <AppText variant="label">{values}</AppText>
      </View>
      {entry.notes ? (
        <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ marginTop: theme.spacing.xxs }}>
          {entry.notes}
        </AppText>
      ) : null}
    </Card>
  );
}

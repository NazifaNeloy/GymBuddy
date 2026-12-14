import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../ui/AppText';
import { Card } from '../ui/Card';

/** One headline number with a label and, optionally, a line of context. */
export function StatTile({ label, value, detail, testID, style }) {
  const theme = useTheme();
  return (
    <Card style={[{ padding: theme.spacing.md }, style]} testID={testID}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <AppText variant="title">{value}</AppText>
      {detail ? (
        <AppText variant="caption" color="textMuted">
          {detail}
        </AppText>
      ) : null}
    </Card>
  );
}

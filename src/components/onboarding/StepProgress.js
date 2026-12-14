import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../ui/AppText';

/** "Step 2 of 3" with a segmented bar. */
export function StepProgress({ step, total }) {
  const { colors, radius, spacing } = useTheme();
  const text = `Step ${step} of ${total}`;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={text}
      accessibilityValue={{ min: 0, max: total, now: step }}
      style={{ marginBottom: spacing.xl }}
      testID="step-progress"
    >
      <AppText variant="caption" color="textMuted" style={{ marginBottom: spacing.xs }}>
        {text}
      </AppText>
      <View style={{ flexDirection: 'row' }}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: radius.pill,
              marginRight: i < total - 1 ? spacing.xs : 0,
              backgroundColor: i < step ? colors.primary : colors.border,
            }}
          />
        ))}
      </View>
    </View>
  );
}

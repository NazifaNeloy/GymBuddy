import { Pressable, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../ui/AppText';

/** One-of-many choice as large cards. options: [{ value, label, description }] */
export function OptionList({ label, options, value, onSelect, testIDPrefix, style }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={style}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onSelect(option.value)}
            accessibilityRole="radio"
            accessibilityLabel={`${option.label}. ${option.description}`}
            accessibilityState={{ checked: selected }}
            testID={`${testIDPrefix}-${option.value}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              padding: spacing.lg,
              marginBottom: spacing.md,
              borderRadius: radius.lg,
              borderWidth: 2, // same width either way, so selecting doesn't shift the text
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceAlt : colors.surface,
            })}
          >
            <View style={{ flex: 1, marginRight: spacing.md }}>
              <AppText variant="heading">{option.label}</AppText>
              <AppText color="textMuted">{option.description}</AppText>
            </View>
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: selected ? colors.primary : colors.borderStrong,
                backgroundColor: selected ? colors.primary : 'transparent',
              }}
            >
              {selected ? (
                <AppText variant="caption" color="onPrimary">
                  ✓
                </AppText>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

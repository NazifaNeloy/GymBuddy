import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { labelEvery } from '../../utils/chartScale';
import { AppText } from '../ui/AppText';
import { AXIS_TEXT, X_LABEL_HEIGHT, X_LABEL_WIDTH } from './chartLayout';

/**
 * Interactive layer around a drawn chart. The chart library only draws the marks, axis and grid;
 * this adds the date labels and one full-height touch column per point, because a tap on the
 * painted mark alone is too small a target (and an empty week has no mark at all).
 *
 * points: [{ key, x, label, name }] with x = centre in dp from the left edge; slot = column width.
 */
export function Plot({ points, slot, index, onPick, summary, testID, children }) {
  const theme = useTheme();
  const last = points.length - 1;
  const every = labelEvery(slot, X_LABEL_WIDTH);

  return (
    <View>
      <View accessible accessibilityRole="image" accessibilityLabel={summary} style={styles.drawing} testID={`${testID}-image`}>
        {children}
      </View>
      {points.map((p, i) =>
        (last - i) % every === 0 ? (
          <AppText
            key={p.key}
            variant="caption"
            color={i === index ? 'text' : 'textMuted'}
            align="center"
            numberOfLines={1}
            aria-hidden
            style={[styles.label, AXIS_TEXT, { left: p.x - X_LABEL_WIDTH / 2 }]}
          >
            {p.label}
          </AppText>
        ) : null
      )}
      {points.map((p, i) => (
        <Pressable
          key={p.key}
          onPress={() => onPick(i)}
          onFocus={() => onPick(i)}
          accessibilityRole="button"
          accessibilityLabel={p.name}
          accessibilityState={{ selected: i === index }}
          testID={`${testID}-point-${i}`}
          style={[
            styles.column,
            { left: p.x - slot / 2, width: slot, borderRadius: theme.radius.sm },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  drawing: { pointerEvents: 'none' },
  label: { position: 'absolute', bottom: 0, width: X_LABEL_WIDTH, height: X_LABEL_HEIGHT },
  column: { position: 'absolute', top: 0, bottom: 0 },
});

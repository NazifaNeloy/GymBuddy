import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

/**
 * Frame shared by all charts: title, a readout of the selected point, the plot, and a
 * "Show numbers" table with the same data (so nothing depends on seeing or tapping the plot).
 *
 * children: (width) => <Plot>. Charts need a pixel width, so it is measured, never hard-coded.
 * rows: [{ key, label, value }] for the table, newest first.
 */
export function ChartCard({ title, subtitle, value, detail, rows, testID, children }) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  const [width, setWidth] = useState(0);
  const [showTable, setShowTable] = useState(false);

  return (
    <Card testID={testID}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {subtitle}
      </AppText>

      {showTable ? (
        <View style={{ marginTop: spacing.md }} testID={`${testID}-table`}>
          {rows.map((row) => (
            <View
              key={row.key}
              accessible
              accessibilityLabel={`${row.label}: ${row.value}`}
              style={[styles.row, { borderBottomColor: colors.border, paddingVertical: spacing.sm }]}
            >
              <AppText variant="caption" color="textMuted">
                {row.label}
              </AppText>
              <AppText variant="label">{row.value}</AppText>
            </View>
          ))}
        </View>
      ) : (
        <>
          <View style={{ marginTop: spacing.md, marginBottom: spacing.sm }} accessibilityLiveRegion="polite">
            <AppText variant="title" testID={`${testID}-value`}>
              {value}
            </AppText>
            <AppText variant="caption" color="textMuted" testID={`${testID}-detail`}>
              {detail}
            </AppText>
          </View>
          <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} testID={`${testID}-plot`}>
            {width > 0 ? children(width) : null}
          </View>
        </>
      )}

      <Button
        title={showTable ? 'Show chart' : 'Show numbers'}
        variant="ghost"
        onPress={() => setShowTable((v) => !v)}
        testID={`${testID}-toggle`}
        style={{ marginTop: spacing.sm }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});

// Shared plot geometry (dp). The width of the plot itself is always measured.
export const PLOT_HEIGHT = 160;
export const Y_LABEL_WIDTH = 44;
export const X_LABEL_WIDTH = 48;
export const X_LABEL_HEIGHT = 18;
export const AXIS_TEXT = { fontSize: 12, lineHeight: 16 };

/** Axis and grid styling used by every chart. Date labels and touches are handled by <Plot>. */
export function axisProps({ colors, typography }, axis, tickLabels) {
  return {
    height: PLOT_HEIGHT,
    maxValue: axis.range,
    noOfSections: axis.sections,
    yAxisLabelTexts: tickLabels,
    yAxisLabelWidth: Y_LABEL_WIDTH,
    yAxisTextStyle: { ...typography.caption, ...AXIS_TEXT, color: colors.textMuted },
    yAxisThickness: 0,
    xAxisThickness: 1,
    xAxisColor: colors.borderStrong,
    xAxisLabelsHeight: X_LABEL_HEIGHT,
    rulesType: 'solid',
    rulesThickness: 1,
    rulesColor: colors.border,
    endSpacing: 0,
    disableScroll: true,
  };
}

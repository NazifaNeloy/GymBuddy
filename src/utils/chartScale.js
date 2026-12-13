import { formatNumber, formatThousands } from './format';

const NICE_STEPS = [1, 2, 2.5, 5, 10];

/**
 * Round axis for a chart: clean tick values that cover min..max.
 * Bars must use includeZero (their length is the value); lines may start higher.
 * Returns { offset, step, sections, range, ticks }: ticks run from offset to offset + range.
 */
export function niceAxis(min, max, { sections = 4, includeZero = false } = {}) {
  let lo = includeZero ? 0 : min;
  let hi = max;
  if (hi <= lo) {
    // One value (or all equal): open a window around it instead of a zero-height axis.
    const pad = Math.max(1, Math.abs(hi) * 0.05);
    lo = includeZero ? 0 : lo - pad;
    hi += pad;
  } else if (!includeZero) {
    // Keep the lowest and highest dots off the edge of the plot, where they would be cut in half.
    const room = (hi - lo) * 0.06;
    lo -= room;
    hi += room;
  }
  const raw = (hi - lo) / sections;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = NICE_STEPS.find((s) => s * magnitude >= raw * 0.999) * magnitude;
  const offset = Math.max(0, Math.floor(lo / step) * step);
  const count = Math.max(1, Math.ceil((hi - offset) / step - 1e-9));
  const ticks = Array.from({ length: count + 1 }, (_, i) => Math.round((offset + i * step) * 100) / 100);
  return { offset, step, sections: count, range: count * step, ticks };
}

/** Tick text in one style per axis: compact (10K) once the axis reaches 10,000, else in full. */
export function formatTicks(ticks) {
  const compact = ticks[ticks.length - 1] >= 10000;
  return ticks.map((t) => {
    if (compact) return t === 0 ? '0' : `${formatNumber(t / 1000)}K`;
    return t >= 1000 ? formatThousands(t) : formatNumber(t);
  });
}

/** Show every nth x label, counted back from the newest, so labels never collide. */
export function labelEvery(slotWidth, labelWidth) {
  return Math.max(1, Math.ceil(labelWidth / Math.max(1, slotWidth)));
}

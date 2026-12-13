import { formatTicks, labelEvery, niceAxis } from './chartScale';

describe('niceAxis', () => {
  it('starts bars at zero and uses round steps that cover the maximum', () => {
    expect(niceAxis(0, 4300, { includeZero: true }).ticks).toEqual([0, 2000, 4000, 6000]);
    expect(niceAxis(0, 4000, { includeZero: true }).ticks).toEqual([0, 1000, 2000, 3000, 4000]);
  });

  it('lets lines start near the data', () => {
    const axis = niceAxis(81, 97);
    expect(axis.offset).toBe(80);
    expect(axis.ticks).toEqual([80, 85, 90, 95, 100]);
    expect(axis.offset + axis.range).toBeGreaterThanOrEqual(97);
  });

  it('never puts the lowest or highest point of a line on the edge', () => {
    const axis = niceAxis(73, 76.4);
    expect(axis.offset).toBeLessThan(73);
    expect(axis.offset + axis.range).toBeGreaterThan(76.4);
    const top = niceAxis(80, 100);
    expect(top.offset).toBeLessThan(80);
    expect(top.offset + top.range).toBeGreaterThan(100);
  });

  it.each([
    [100, 100],
    [0, 0],
    [0.5, 0.5],
    [82.5, 83],
  ])('gives a usable axis for %p..%p', (min, max) => {
    const axis = niceAxis(min, max);
    expect(axis.range).toBeGreaterThan(0);
    expect(axis.offset).toBeGreaterThanOrEqual(0);
    expect(axis.offset).toBeLessThanOrEqual(min);
    expect(axis.offset + axis.range).toBeGreaterThanOrEqual(max);
    expect(axis.ticks).toHaveLength(axis.sections + 1);
  });

  it('handles a chart with no volume at all', () => {
    const axis = niceAxis(0, 0, { includeZero: true });
    expect(axis.offset).toBe(0);
    expect(axis.range).toBeGreaterThan(0);
  });
});

describe('formatTicks', () => {
  it('uses one style per axis', () => {
    expect(formatTicks([0, 1000, 2000])).toEqual(['0', '1,000', '2,000']);
    expect(formatTicks([0, 5000, 10000])).toEqual(['0', '5K', '10K']);
    expect(formatTicks([80, 82.5, 85])).toEqual(['80', '82.5', '85']);
  });
});

describe('labelEvery', () => {
  it('thins labels only when they would collide', () => {
    expect(labelEvery(100, 48)).toBe(1);
    expect(labelEvery(35, 48)).toBe(2);
  });
});

import { addDays } from './date';
import { weightChange, weightTrend } from './weightTrend';

const p = (date, weightKg) => ({ date, weightKg });

describe('weightTrend', () => {
  it('shows single days while the log covers two weeks or less', () => {
    const series = [p('2026-12-01', 72), p('2026-12-03', 71.5), p('2026-12-15', 71)];
    const trend = weightTrend(series);
    expect(trend.mode).toBe('day');
    expect(trend.points.map((x) => [x.date, x.slot])).toEqual([['2026-12-01', 0], ['2026-12-03', 1], ['2026-12-15', 2]]);
  });

  it('averages per week after that, and leaves a gap for weeks without entries', () => {
    const series = [p('2026-11-16', 74), p('2026-11-18', 73), p('2026-12-01', 72), p('2026-12-07', 71)];
    const trend = weightTrend(series);
    expect(trend).toEqual({
      mode: 'week',
      slots: 4,
      points: [
        { date: '2026-11-16', weightKg: 73.5, slot: 0 },
        { date: '2026-11-30', weightKg: 72, slot: 2 },
        { date: '2026-12-07', weightKg: 71, slot: 3 },
      ],
    });
  });

  it('keeps the latest 10 days or weeks', () => {
    const daily = Array.from({ length: 13 }, (_, i) => p(addDays('2026-12-01', i), 70 + i));
    expect(weightTrend(daily).points).toHaveLength(10);
    expect(weightTrend(daily).points[0].date).toBe('2026-12-04');

    const weekly = Array.from({ length: 30 }, (_, i) => p(addDays('2026-01-05', i * 7), 70 + i));
    const trend = weightTrend(weekly);
    expect(trend.points).toHaveLength(10);
    expect(trend.slots).toBe(10);
    expect(trend.points[9].weightKg).toBe(99);
  });

  it('still draws one point when the older entries fall outside the window', () => {
    const trend = weightTrend([p('2025-01-06', 80), p('2026-12-07', 71)]);
    expect(trend.points).toEqual([{ date: '2026-12-07', weightKg: 71, slot: 0 }]);
    expect(trend.slots).toBe(1);
  });

  it('handles an empty log', () => {
    expect(weightTrend([]).points).toEqual([]);
  });
});

describe('weightChange', () => {
  it('compares the latest weight with the oldest one in the window', () => {
    const series = [p('2026-10-01', 80), p('2026-11-10', 74), p('2026-11-20', 73), p('2026-12-07', 71.5)];
    expect(weightChange(series, 30)).toEqual({ changeKg: -2.5, since: '2026-11-10' });
  });

  it('is null without a second weight in the window', () => {
    expect(weightChange([], 30)).toBeNull();
    expect(weightChange([p('2026-12-07', 71)], 30)).toBeNull();
    expect(weightChange([p('2026-01-01', 80), p('2026-12-07', 71)], 30)).toBeNull();
  });
});

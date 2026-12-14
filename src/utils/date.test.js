import {
  addDays,
  diffDays,
  formatDate,
  formatWeekday,
  formatDayMonth,
  formatTimeOfDay,
  parseDateKey,
  parseTimeOfDay,
  startOfWeekKey,
  toDateKey,
  todayKey,
} from './date';

describe('date utils', () => {
  it('parses valid YYYY-MM-DD keys and rejects invalid calendar dates', () => {
    const d = parseDateKey('2026-11-30');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(10);
    expect(d.getDate()).toBe(30);

    expect(parseDateKey('2026-02-30')).toBeNull();
    expect(parseDateKey('2026-13-01')).toBeNull();
    expect(parseDateKey('not-a-date')).toBeNull();
  });

  it('normalizes YYYY-MM-DD, Date objects, and ISO timestamps to date keys', () => {
    expect(toDateKey('2026-11-30')).toBe('2026-11-30');
    expect(toDateKey('2026-02-30')).toBeNull();
    expect(toDateKey(new Date(2026, 10, 15, 23, 59, 0))).toBe('2026-11-15');
    expect(toDateKey('2026-11-15T12:00:00.000Z')).toBe('2026-11-15');
    expect(toDateKey(null)).toBeNull();
    expect(toDateKey('invalid')).toBeNull();
  });

  it('shifts days across month and year boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('bad', 1)).toBeNull();
  });

  it('computes whole calendar day differences', () => {
    expect(diffDays('2026-11-25', '2026-11-30')).toBe(5);
    expect(diffDays('2026-11-30', '2026-11-25')).toBe(-5);
    expect(diffDays('2026-03-07', '2026-03-09')).toBe(2);
    expect(diffDays('bad', '2026-11-30')).toBeNull();
  });

  it('computes Monday-start and Sunday-start week keys', () => {
    // 2026-12-01 is a Tuesday
    expect(startOfWeekKey('2026-12-01', 1)).toBe('2026-11-30');
    expect(startOfWeekKey('2026-12-06', 1)).toBe('2026-11-30'); // Sunday belongs to Mon-start week
    expect(startOfWeekKey('2026-12-01', 0)).toBe('2026-11-29'); // Sunday-start week
  });

  it('returns todayKey from provided Date', () => {
    expect(todayKey(new Date(2026, 11, 1, 9, 30))).toBe('2026-12-01');
  });
});

describe('time of day', () => {
  it('parses HH:MM and Postgres HH:MM:SS', () => {
    expect(parseTimeOfDay('18:30')).toEqual({ hour: 18, minute: 30 });
    expect(parseTimeOfDay(' 07:05:00 ')).toEqual({ hour: 7, minute: 5 });
    expect(parseTimeOfDay('00:00')).toEqual({ hour: 0, minute: 0 });
  });

  it('rejects invalid times', () => {
    ['24:00', '7:30', '12:60', '', null, 1830].forEach((v) => expect(parseTimeOfDay(v)).toBeNull());
  });

  it('formats as HH:MM:00', () => {
    expect(formatTimeOfDay({ hour: 6, minute: 5 })).toBe('06:05:00');
  });
});

describe('formatDayMonth', () => {
  it('formats a short local date and tolerates bad input', () => {
    expect(formatDayMonth('2026-12-07')).toBe('7 Dec');
    expect(formatDayMonth(new Date(2026, 0, 31, 23, 30).toISOString())).toBe('31 Jan');
    expect(formatDayMonth(null)).toBe('');
  });
});

describe('formatDate', () => {
  it('includes the year', () => {
    expect(formatDate('2025-12-07')).toBe('7 Dec 2025');
    expect(formatDate('nonsense')).toBe('');
  });
});

describe('formatWeekday', () => {
  it('names the local weekday', () => {
    expect(formatWeekday('2026-12-07')).toBe('Monday');
    expect(formatWeekday(new Date(2026, 11, 13, 23, 30))).toBe('Sunday');
    expect(formatWeekday('nonsense')).toBe('');
  });
});

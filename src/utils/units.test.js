import {
  formatBodyWeight,
  formatLoggedWeight,
  formatVolume,
  formatWeight,
  kgToLb,
  lbToKg,
  normalizeUnitSystem,
  parseWeightInput,
  roundDisplayWeight,
  toBodyWeight,
  toDisplayWeight,
  toLoggedWeight,
  toStorageKg,
} from './units';

describe('units', () => {
  it('normalizes unit systems safely', () => {
    expect(normalizeUnitSystem('lb')).toBe('lb');
    expect(normalizeUnitSystem('kg')).toBe('kg');
    expect(normalizeUnitSystem(undefined)).toBe('kg');
    expect(normalizeUnitSystem('stones')).toBe('kg');
  });

  it('converts between kg and lb', () => {
    expect(kgToLb(100)).toBeCloseTo(220.462, 2);
    expect(lbToKg(220.462262185)).toBeCloseTo(100, 4);
    expect(kgToLb('bad')).toBe(0);
    expect(lbToKg(null)).toBe(0);
  });

  it('rounds display weights to 0.5 kg and 1 lb', () => {
    expect(roundDisplayWeight(62.24, 'kg')).toBe(62);
    expect(roundDisplayWeight(62.26, 'kg')).toBe(62.5);
    expect(roundDisplayWeight(135.4, 'lb')).toBe(135);
    expect(roundDisplayWeight(135.6, 'lb')).toBe(136);
  });

  it('converts stored kg to rounded display weight', () => {
    expect(toDisplayWeight(62.3, 'kg')).toBe(62.5);
    expect(toDisplayWeight(60, 'lb')).toBe(132);
    expect(toDisplayWeight(100, 'lb')).toBe(220);
    expect(toDisplayWeight(null, 'kg')).toBeNull();
    expect(toDisplayWeight(undefined, 'lb')).toBeNull();
  });

  it('converts display input back to storage kg clamped to 0..1000', () => {
    expect(toStorageKg(62.5, 'kg')).toBe(62.5);
    expect(toStorageKg(135, 'lb')).toBe(61.23);
    expect(toStorageKg(5000, 'kg')).toBe(1000);
    expect(toStorageKg(-5, 'kg')).toBeNull();
    expect(toStorageKg('', 'lb')).toBeNull();
  });

  it('parses user text input with comma support and ignores incomplete values', () => {
    expect(parseWeightInput('62,5', 'kg')).toBe(62.5);
    expect(parseWeightInput(' 225 ', 'lb')).toBe(102.06);
    expect(parseWeightInput('', 'kg')).toBeNull();
    expect(parseWeightInput('62.', 'kg')).toBeNull();
    expect(parseWeightInput('-10', 'kg')).toBeNull();
    expect(parseWeightInput('abc', 'lb')).toBeNull();
  });

  it('formats weights with and without units', () => {
    expect(formatWeight(62.5, 'kg')).toBe('62.5 kg');
    expect(formatWeight(60, 'lb')).toBe('132 lb');
    expect(formatWeight(60, 'lb', { includeUnit: false })).toBe('132');
    expect(formatWeight(null, 'kg')).toBe('0 kg');
  });
});

describe('logged weight', () => {
  it('gives back exactly what was typed, for every 0.25 lb and 0.25 kg step', () => {
    for (let quarters = 0; quarters <= 4000; quarters += 1) {
      const typed = quarters / 4;
      expect(toLoggedWeight(toStorageKg(typed, 'lb'), 'lb')).toBe(typed);
      expect(toLoggedWeight(toStorageKg(typed, 'kg'), 'kg')).toBe(typed);
    }
  });

  it('formats a set weight without rounding it to a whole pound', () => {
    expect(formatLoggedWeight(toStorageKg(12.5, 'lb'), 'lb')).toBe('12.5 lb');
    expect(formatLoggedWeight(61.25, 'kg')).toBe('61.25 kg');
    expect(formatLoggedWeight(60, 'lb')).toBe('132.3 lb');
    expect(formatLoggedWeight(null)).toBe('0 kg');
    expect(toLoggedWeight(null, 'lb')).toBeNull();
    expect(toLoggedWeight('abc')).toBeNull();
  });

  it('formats volume totals in either unit', () => {
    expect(formatVolume(12500)).toBe('12,500 kg');
    expect(formatVolume(900, 'lb')).toBe('1,984 lb');
    expect(formatVolume('900', 'lb')).toBe('1,984 lb'); // Postgres numerics can arrive as text
  });
});

describe('body weight', () => {
  it('keeps 0.1 precision in both units', () => {
    expect(formatBodyWeight(72.3, 'kg')).toBe('72.3 kg');
    expect(formatBodyWeight(72.76, 'lb')).toBe('160.4 lb');
    expect(formatBodyWeight(null)).toBe('');
  });

  it('gives back exactly what was typed, for every 0.1 step in lb', () => {
    for (let tenths = 1000; tenths <= 3000; tenths += 1) {
      const typed = tenths / 10;
      expect(toBodyWeight(parseWeightInput(String(typed), 'lb'), 'lb')).toBe(typed);
    }
  });
});

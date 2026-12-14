import { formatNumber, formatThousands } from './format';

export const LB_PER_KG = 2.20462262185;
export const MAX_WEIGHT_KG = 1000;

/** Normalize a user unit preference to 'kg' or 'lb'. */
export function normalizeUnitSystem(unit) {
  return unit === 'lb' ? 'lb' : 'kg';
}

/** Raw kg -> lb conversion. */
export function kgToLb(kg) {
  const n = Number(kg);
  if (!Number.isFinite(n)) return 0;
  return n * LB_PER_KG;
}

/** Raw lb -> kg conversion. */
export function lbToKg(lb) {
  const n = Number(lb);
  if (!Number.isFinite(n)) return 0;
  return n / LB_PER_KG;
}

/** Round a weight for display: nearest 0.5 kg or nearest 1 lb. */
export function roundDisplayWeight(value, unit = 'kg') {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return normalizeUnitSystem(unit) === 'lb' ? Math.round(n) : Math.round(n * 2) / 2;
}

/** Convert stored kg into the user's display unit, rounded to 0.5 kg / 1 lb. */
export function toDisplayWeight(kg, unit = 'kg') {
  if (kg === null || kg === undefined || kg === '') return null;
  const n = Number(kg);
  if (!Number.isFinite(n)) return null;
  const u = normalizeUnitSystem(unit);
  return roundDisplayWeight(u === 'lb' ? kgToLb(n) : n, u);
}

/** Convert a user-entered weight in `unit` into storage kg (2 decimals, clamped 0..1000). */
export function toStorageKg(value, unit = 'kg') {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  const rawKg = normalizeUnitSystem(unit) === 'lb' ? lbToKg(n) : n;
  return Math.min(MAX_WEIGHT_KG, Math.max(0, Math.round(rawKg * 100) / 100));
}

/**
 * Parse a weight text input (supports comma decimals, rejects incomplete strings like "62." or "").
 * Returns storage kg rounded to 2 decimal places, or null if not a complete valid number.
 */
export function parseWeightInput(text, unit = 'kg') {
  if (typeof text !== 'string') return null;
  const normalized = text.replace(',', '.').trim();
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  return toStorageKg(Number(normalized), unit);
}

/** Format a stored kg weight for display in the given unit system. */
export function formatWeight(kg, unit = 'kg', { includeUnit = true } = {}) {
  const u = normalizeUnitSystem(unit);
  const display = toDisplayWeight(kg, u) ?? 0;
  const num = formatNumber(display);
  return includeUnit ? `${num} ${u}` : num;
}

/**
 * A logged set's weight in the display unit, fine enough to give back exactly what was typed:
 * 0.01 kg, or 0.05 lb so 2.5 and 1.25 lb plates survive the trip through kg.
 * Use this for weights someone lifted; toDisplayWeight is for estimates and charts.
 */
export function toLoggedWeight(kg, unit = 'kg') {
  if (kg === null || kg === undefined || kg === '') return null;
  const n = Number(kg);
  if (!Number.isFinite(n)) return null;
  return normalizeUnitSystem(unit) === 'lb' ? Math.round(kgToLb(n) * 20) / 20 : Math.round(n * 100) / 100;
}

export function formatLoggedWeight(kg, unit = 'kg') {
  return `${formatNumber(toLoggedWeight(kg, unit) ?? 0)} ${normalizeUnitSystem(unit)}`;
}

/** A volume total (Σ weight × reps, stored in kg) in the display unit: "12,500 kg". */
export function formatVolume(kg, unit = 'kg') {
  const u = normalizeUnitSystem(unit);
  return `${formatThousands(u === 'lb' ? kgToLb(kg) : kg)} ${u}`;
}

/**
 * Body weight in the display unit, to 0.1 (bathroom-scale precision).
 * Gym weights round to 0.5 kg / 1 lb instead, which would hide most body-weight changes.
 */
export function toBodyWeight(kg, unit = 'kg') {
  if (kg === null || kg === undefined || kg === '') return null;
  const n = Number(kg);
  if (!Number.isFinite(n)) return null;
  return Math.round((normalizeUnitSystem(unit) === 'lb' ? kgToLb(n) : n) * 10) / 10;
}

export function formatBodyWeight(kg, unit = 'kg') {
  const value = toBodyWeight(kg, unit);
  return value === null ? '' : `${formatNumber(value)} ${normalizeUnitSystem(unit)}`;
}

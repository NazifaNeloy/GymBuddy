const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatParts(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Parse a YYYY-MM-DD key into a local midnight Date, or null if invalid. */
export function parseDateKey(key) {
  if (typeof key !== 'string') return null;
  const match = DATE_KEY_RE.exec(key.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/**
 * Convert a Date, ISO timestamp, or YYYY-MM-DD string into a local calendar key (YYYY-MM-DD).
 * Bare YYYY-MM-DD strings are validated and kept without timezone shifting.
 */
export function toDateKey(input) {
  if (!input) return null;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (DATE_KEY_RE.test(trimmed)) {
      return parseDateKey(trimmed) ? trimmed : null;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return formatParts(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
  }
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return formatParts(input.getFullYear(), input.getMonth() + 1, input.getDate());
  }
  if (typeof input === 'number' && Number.isFinite(input)) {
    const parsed = new Date(input);
    return formatParts(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
  }
  return null;
}

/** Return today's local YYYY-MM-DD key. */
export function todayKey(now = new Date()) {
  return toDateKey(now);
}

/** Shift a date or YYYY-MM-DD key by `deltaDays` calendar days, returning YYYY-MM-DD. */
export function addDays(input, deltaDays) {
  const key = toDateKey(input);
  if (!key) return null;
  const base = parseDateKey(key);
  base.setDate(base.getDate() + Math.trunc(deltaDays));
  return formatParts(base.getFullYear(), base.getMonth() + 1, base.getDate());
}

/** Whole calendar days from `fromInput` to `toInput` (DST-safe via UTC midnight). */
export function diffDays(fromInput, toInput) {
  const fromDate = parseDateKey(toDateKey(fromInput));
  const toDate = parseDateKey(toDateKey(toInput));
  if (!fromDate || !toDate) return null;
  const fromUtc = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const toUtc = Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate());
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

/**
 * Return the YYYY-MM-DD key for the start of the week containing `input`.
 * `weekStartsOn`: 0 = Sunday, 1 = Monday (default).
 */
export function startOfWeekKey(input, weekStartsOn = 1) {
  const key = toDateKey(input);
  if (!key) return null;
  const date = parseDateKey(key);
  const start = weekStartsOn === 0 ? 0 : 1;
  const offset = (date.getDay() - start + 7) % 7;
  return addDays(key, -offset);
}

const TIME_OF_DAY_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/** Parse 'HH:MM' or 'HH:MM:SS' (Postgres `time`) into { hour, minute }, or null if invalid. */
export function parseTimeOfDay(value) {
  const match = typeof value === 'string' ? TIME_OF_DAY_RE.exec(value.trim()) : null;
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

/** { hour, minute } -> 'HH:MM:00' (the format Postgres returns for `time`). */
export function formatTimeOfDay({ hour, minute }) {
  return `${pad2(hour)}:${pad2(minute)}:00`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Weekday name of a local date: '2026-12-07' -> 'Monday'. Empty string if invalid. */
export function formatWeekday(input) {
  const date = parseDateKey(toDateKey(input));
  return date ? WEEKDAYS[date.getDay()] : '';
}

/** Short local date for labels: '2026-12-07' -> '7 Dec'. Empty string if invalid. */
export function formatDayMonth(input) {
  const date = parseDateKey(toDateKey(input));
  return date ? `${date.getDate()} ${MONTHS[date.getMonth()]}` : '';
}

/** Local date with year, for logs that span years: '2026-12-07' -> '7 Dec 2026'. */
export function formatDate(input) {
  const date = parseDateKey(toDateKey(input));
  return date ? `${formatDayMonth(input)} ${date.getFullYear()}` : '';
}

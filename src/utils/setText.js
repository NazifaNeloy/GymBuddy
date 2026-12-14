import { plural } from './format';
import { formatLoggedWeight, formatVolume, formatWeight } from './units';

const withReps = (text, reps) => (reps ? `${text} × ${reps}` : text);

/** One logged set in words: '60 kg × 8', '12 reps' or '45 sec'. */
export function describeSet(set, tracking = 'weight_reps', unit = 'kg') {
  if (tracking === 'duration') return `${set.duration_seconds ?? 0} sec`;
  if (tracking === 'bodyweight_reps') return plural(set.reps, 'rep');
  return `${formatLoggedWeight(set.weight_kg, unit)} × ${set.reps}`;
}

const RECORD_LABELS = {
  max_weight: 'Heaviest set',
  max_e1rm: 'Estimated 1RM',
  max_reps: 'Most reps',
  max_volume: 'Best set volume',
};

/** Order in which an exercise's records are listed. */
export const RECORD_ORDER = Object.keys(RECORD_LABELS);

export const recordLabel = (type) => RECORD_LABELS[type] ?? 'Record';

/** A record's value in the display unit. Pass reps to add '× 8' to the heaviest set. */
export function describeRecord(type, value, unit = 'kg', reps = null) {
  if (type === 'max_weight') return withReps(formatLoggedWeight(value, unit), reps);
  if (type === 'max_e1rm') return formatWeight(value, unit);
  if (type === 'max_volume') return formatVolume(value, unit);
  return plural(Number(value), 'rep');
}

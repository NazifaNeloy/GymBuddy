import { newId, nowIso } from './id';
import { setE1rm } from './oneRepMax';

export const RECORD_TYPES = ['max_weight', 'max_reps', 'max_e1rm', 'max_volume'];

const round2 = (n) => Math.round(n * 100) / 100;

function asArray(records) {
  if (!records) return [];
  return Array.isArray(records) ? records : Object.values(records);
}

/**
 * Compute candidate PR values for one logged set.
 * Ignores warm-ups, deleted sets, and incomplete sets.
 */
export function extractSetRecords(set) {
  if (!set || set.deleted_at || !set.completed_at || set.is_warmup) return {};

  const weight = Number(set.weight_kg) || 0;
  const reps = Number(set.reps) || 0;
  const out = {};

  if (weight > 0) out.max_weight = round2(weight);
  if (reps > 0) out.max_reps = Math.round(reps);

  const e1rm = setE1rm(set);
  if (e1rm !== null && e1rm > 0) out.max_e1rm = e1rm;

  if (weight > 0 && reps > 0) out.max_volume = round2(weight * reps);

  return out;
}

/**
 * Compare completed sets from a workout against existing `personal_records`.
 * Reuses the existing PR row `id` for `(exercise_id, record_type)` to satisfy the DB unique constraint.
 * Returns `{ records, broken }` where `records` are ready to persist and queue, and `broken` includes `previousValue`.
 */
export function detectPersonalRecords({ sets = [], existingRecords = {}, userId, now = nowIso() }) {
  const existingByKey = new Map();
  for (const r of asArray(existingRecords)) {
    if (!r || !r.exercise_id || !r.record_type) continue;
    if (userId && r.user_id && r.user_id !== userId) continue;
    existingByKey.set(`${r.exercise_id}:${r.record_type}`, r);
  }

  // Pick the highest candidate per (exercise_id, record_type) across all sets in this workout.
  const bestByKey = new Map();
  for (const set of asArray(sets)) {
    const candidates = extractSetRecords(set);
    for (const type of RECORD_TYPES) {
      const value = candidates[type];
      if (value === undefined) continue;
      const key = `${set.exercise_id}:${type}`;
      const currentBest = bestByKey.get(key);
      if (!currentBest || value > currentBest.value) {
        bestByKey.set(key, { set, type, value });
      }
    }
  }

  const records = [];
  const broken = [];

  for (const [key, { set, type, value }] of bestByKey.entries()) {
    const prev = existingByKey.get(key);
    const previousValue = prev && !prev.deleted_at ? Number(prev.value) : null;
    if (previousValue !== null && value <= previousValue) continue;

    const record = {
      id: prev?.id ?? newId(),
      user_id: userId ?? set.user_id,
      exercise_id: set.exercise_id,
      record_type: type,
      value,
      weight_kg: round2(Number(set.weight_kg) || 0),
      reps: Math.round(Number(set.reps) || 0),
      workout_set_id: set.id,
      achieved_at: set.completed_at || now,
      created_at: prev?.created_at ?? now,
      updated_at: now,
      deleted_at: null,
    };
    records.push(record);
    broken.push({ record, previousValue });
  }

  return { records, broken };
}

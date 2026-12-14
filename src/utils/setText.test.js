import { describeRecord, describeSet, recordLabel } from './setText';

it('describes a set by how the exercise is tracked', () => {
  expect(describeSet({ weight_kg: 62.5, reps: 8 })).toBe('62.5 kg × 8');
  expect(describeSet({ weight_kg: 60, reps: 8 }, 'weight_reps', 'lb')).toBe('132.3 lb × 8');
  expect(describeSet({ weight_kg: 0, reps: 1 }, 'bodyweight_reps')).toBe('1 rep');
  expect(describeSet({ duration_seconds: 45 }, 'duration')).toBe('45 sec');
  expect(describeSet({ duration_seconds: null }, 'duration')).toBe('0 sec');
});

it('describes records in the chosen unit', () => {
  expect(recordLabel('max_e1rm')).toBe('Estimated 1RM');
  expect(describeRecord('max_weight', 90, 'kg', 10)).toBe('90 kg × 10');
  expect(describeRecord('max_weight', 90, 'lb')).toBe('198.4 lb');
  expect(describeRecord('max_e1rm', 120, 'kg')).toBe('120 kg');
  expect(describeRecord('max_volume', '900', 'lb')).toBe('1,984 lb');
  expect(describeRecord('max_reps', '12')).toBe('12 reps');
});

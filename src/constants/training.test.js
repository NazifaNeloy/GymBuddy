import { EXPERIENCE_LEVELS, GOALS, UNIT_SYSTEMS } from '../store/settingsStore';
import { EXPERIENCE_OPTIONS, GOAL_OPTIONS, UNIT_OPTIONS } from './training';

it.each([
  ['goals', GOAL_OPTIONS, GOALS],
  ['experience levels', EXPERIENCE_OPTIONS, EXPERIENCE_LEVELS],
  ['units', UNIT_OPTIONS, UNIT_SYSTEMS],
])('offers exactly the %s the settings accept', (_, options, allowed) => {
  expect(options.map((o) => o.value).sort()).toEqual([...allowed].sort());
});

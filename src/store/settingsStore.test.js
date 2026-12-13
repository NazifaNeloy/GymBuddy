import AsyncStorage from '@react-native-async-storage/async-storage';
import * as queue from '../services/sync/queue';
import { registerPullTarget } from '../services/sync/syncEngine';
import {
  DEFAULT_REMINDER_TIME,
  DEFAULT_SETTINGS,
  selectSetting,
  useSettingsStore,
  validateSettings,
} from './settingsStore';

jest.mock('../services/sync/syncEngine', () => ({ registerPullTarget: jest.fn(), syncNow: jest.fn() }));

const pullTarget = registerPullTarget.mock.calls[0][0];

const USER = 'user-1';
const T0 = '2026-12-06T08:00:00.000Z';
const T1 = '2026-12-06T09:00:00.000Z';
const T2 = '2026-12-06T10:00:00.000Z';
const store = () => useSettingsStore.getState();
const get = (key) => selectSetting(store(), key);
const opts = (now = T1) => ({ userId: USER, now });
const serverRow = (extra = {}) => ({
  id: USER,
  display_name: 'Nazifa',
  avatar_path: null,
  unit_system: 'kg',
  theme: 'system',
  experience_level: 'beginner',
  goal: null,
  weekly_target: 3,
  reminders_enabled: false,
  reminder_time: null,
  onboarding_completed: false,
  created_at: T0,
  updated_at: T0,
  synced_at: T0,
  ...extra,
});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queue.__resetForTests();
  store().reset();
});

describe('validateSettings', () => {
  it('cleans valid values and ignores unknown keys', () => {
    expect(
      validateSettings({
        display_name: '  Neloy ',
        theme: 'dark',
        unit_system: 'lb',
        weekly_target: '4',
        reminder_time: '7:30',
        goal: null,
        is_admin: true,
      })
    ).toEqual({
      errors: { reminder_time: 'Enter a time like 18:30.' },
      values: { display_name: 'Neloy', theme: 'dark', unit_system: 'lb', weekly_target: 4, goal: null },
    });
    expect(validateSettings({ reminder_time: '07:30' }).values).toEqual({ reminder_time: '07:30:00' });
    expect(validateSettings({ display_name: '   ' }).values).toEqual({ display_name: null });
  });

  it('rejects values the database would refuse', () => {
    const { errors } = validateSettings({
      theme: 'blue',
      unit_system: 'stone',
      experience_level: 'pro',
      goal: 'fun',
      weekly_target: 8,
      display_name: 'x'.repeat(61),
    });
    expect(Object.keys(errors).sort()).toEqual(
      ['display_name', 'experience_level', 'goal', 'theme', 'unit_system', 'weekly_target'].sort()
    );
    expect(validateSettings({ weekly_target: 2.5 }).errors.weekly_target).toBeDefined();
  });
});

describe('defaults', () => {
  it('match the database defaults before anything is pulled', () => {
    Object.entries(DEFAULT_SETTINGS).forEach(([key, value]) => expect(get(key)).toEqual(value));
  });
});

describe('updateSettings', () => {
  it('applies at once and queues only the edited fields for the own profile row', async () => {
    await expect(store().updateSettings({ theme: 'dark' }, opts())).resolves.toEqual({ ok: true });
    expect(get('theme')).toBe('dark');
    const [entry] = await queue.getAll();
    expect(entry).toMatchObject({ table: 'profiles', op: 'upsert', rowId: USER });
    expect(entry.payload).toEqual({ id: USER, theme: 'dark', updated_at: T1 });
  });

  it('accumulates edits so the coalesced queue entry carries all of them', async () => {
    await store().updateSettings({ theme: 'dark' }, opts(T1));
    await store().updateSettings({ unit_system: 'lb' }, opts(T2));
    const all = await queue.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].payload).toEqual({ id: USER, theme: 'dark', unit_system: 'lb', updated_at: T2 });
  });

  it('never sends fields that were not edited (cannot blank the server profile)', async () => {
    await store().updateSettings({ weekly_target: 5 }, opts());
    const [entry] = await queue.getAll();
    expect(entry.payload).not.toHaveProperty('display_name');
    expect(entry.payload).not.toHaveProperty('synced_at');
  });

  it('returns errors and changes nothing for invalid input', async () => {
    await expect(store().updateSettings({ weekly_target: 0 }, opts())).resolves.toMatchObject({ ok: false });
    expect(get('weekly_target')).toBe(3);
    expect(await queue.getAll()).toEqual([]);
  });

  it('turning reminders on without a time uses the default time', async () => {
    await store().updateSettings({ reminders_enabled: true }, opts());
    expect(get('reminder_time')).toBe(DEFAULT_REMINDER_TIME);
    await store().updateSettings({ reminder_time: '06:15' }, opts(T2));
    await store().updateSettings({ reminders_enabled: false }, opts(T2));
    await store().updateSettings({ reminders_enabled: true }, opts(T2));
    expect(get('reminder_time')).toBe('06:15:00');
  });

  it('completeOnboarding saves the answers and marks onboarding done', async () => {
    await store().completeOnboarding({ goal: 'muscle', experienceLevel: 'intermediate', unitSystem: 'lb', weeklyTarget: 4 }, opts());
    expect(get('onboarding_completed')).toBe(true);
    expect((await queue.getAll())[0].payload).toEqual({
      id: USER,
      goal: 'muscle',
      experience_level: 'intermediate',
      unit_system: 'lb',
      weekly_target: 4,
      onboarding_completed: true,
      updated_at: T1,
    });
  });
});

describe('pull (applyRemote)', () => {
  it('is registered for profiles', () => {
    expect(pullTarget).toMatchObject({ table: 'profiles' });
    expect(pullTarget.columns).toContain('reminder_time');
  });

  it('stores the server profile and cursor', () => {
    pullTarget.applyRemote([serverRow({ theme: 'light', weekly_target: 5 })], 'c1');
    expect(get('theme')).toBe('light');
    expect(get('weekly_target')).toBe(5);
    expect(get('display_name')).toBe('Nazifa');
    expect(pullTarget.getCursor()).toBe('c1');
  });

  it('keeps local edits over an older server row', async () => {
    await store().updateSettings({ theme: 'dark' }, opts(T1));
    pullTarget.applyRemote([serverRow({ theme: 'light', updated_at: T0 })], 'c1');
    expect(get('theme')).toBe('dark');
    expect(get('display_name')).toBe('Nazifa'); // other fields come from the server
  });

  it('clears local edits once the server has them', async () => {
    await store().updateSettings({ theme: 'dark' }, opts(T1));
    pullTarget.applyRemote([serverRow({ theme: 'dark', updated_at: T1 })], 'c2');
    expect(store().pending).toEqual({});
    expect(get('theme')).toBe('dark');
  });

  it('lets a newer edit from another device win (last write wins)', async () => {
    await store().updateSettings({ theme: 'dark' }, opts(T1));
    pullTarget.applyRemote([serverRow({ theme: 'light', updated_at: T2 })], 'c3');
    expect(get('theme')).toBe('light');
  });

  it('only moves the cursor when nothing changed', () => {
    pullTarget.applyRemote([serverRow()], 'c1');
    pullTarget.applyRemote([], 'c1');
    expect(store().profile).toMatchObject({ display_name: 'Nazifa' });
  });
});

it('reset returns to the defaults (sign-out)', async () => {
  pullTarget.applyRemote([serverRow({ theme: 'dark' })], 'c1');
  await store().updateSettings({ unit_system: 'lb' }, opts());
  store().reset();
  expect(store()).toMatchObject({ profile: null, pending: {}, pendingUpdatedAt: null, cursor: null });
  expect(get('theme')).toBe('system');
});

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  CHANNELS,
  REMINDER_ID,
  REST_TIMER_ID,
  __resetForTests,
  applyReminderSettings,
  cancelAllNotifications,
  cancelRestTimerAlert,
  configureNotifications,
  ensurePermission,
  scheduleDailyReminder,
  scheduleRestTimerAlert,
} from './notifications';

const originalOS = Platform.OS;
const setOS = (os) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

beforeEach(() => {
  jest.clearAllMocks();
  __resetForTests();
  setOS('ios');
  Notifications.getPermissionsAsync.mockResolvedValue({ status: 'granted', canAskAgain: true });
  Notifications.requestPermissionsAsync.mockResolvedValue({ status: 'granted' });
});

afterAll(() => setOS(originalOS));

describe('configureNotifications', () => {
  it('sets the foreground handler once and creates Android channels', async () => {
    setOS('android');
    await configureNotifications();
    await configureNotifications();
    expect(Notifications.setNotificationHandler).toHaveBeenCalledTimes(1);
    const behaviour = await Notifications.setNotificationHandler.mock.calls[0][0].handleNotification();
    expect(behaviour).toMatchObject({ shouldShowBanner: true, shouldPlaySound: true });
    expect(Notifications.setNotificationChannelAsync.mock.calls.map((c) => c[0])).toEqual([
      CHANNELS.reminders,
      CHANNELS.restTimer,
    ]);
  });

  it('creates no channels on iOS', async () => {
    await configureNotifications();
    expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
  });
});

describe('ensurePermission', () => {
  it('only prompts when asked to and the user has not decided', async () => {
    Notifications.getPermissionsAsync.mockResolvedValue({ status: 'undetermined', canAskAgain: true });
    await expect(ensurePermission()).resolves.toBe('undetermined');
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await expect(ensurePermission({ ask: true })).resolves.toBe('granted');
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('does not prompt again after a permanent refusal', async () => {
    Notifications.getPermissionsAsync.mockResolvedValue({ status: 'denied', canAskAgain: false });
    await expect(ensurePermission({ ask: true })).resolves.toBe('denied');
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('daily reminder', () => {
  it('replaces any previous reminder with a daily trigger at the chosen time', async () => {
    await expect(scheduleDailyReminder('18:30:00')).resolves.toBe(true);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(REMINDER_ID);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: REMINDER_ID,
        trigger: { type: 'daily', hour: 18, minute: 30, channelId: CHANNELS.reminders },
      })
    );
  });

  it('refuses an invalid time', async () => {
    await expect(scheduleDailyReminder('25:00')).resolves.toBe(false);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('applyReminderSettings schedules, cancels, or skips without permission (never prompts)', async () => {
    await expect(applyReminderSettings({ enabled: true, time: '07:00:00' })).resolves.toBe('scheduled');

    await expect(applyReminderSettings({ enabled: false, time: '07:00:00' })).resolves.toBe('cancelled');
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenLastCalledWith(REMINDER_ID);

    Notifications.getPermissionsAsync.mockResolvedValue({ status: 'undetermined', canAskAgain: true });
    Notifications.scheduleNotificationAsync.mockClear();
    await expect(applyReminderSettings({ enabled: true, time: '07:00:00' })).resolves.toBe('no_permission');
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe('rest timer alert', () => {
  it('schedules an on-time alert for when rest ends, replacing the old one', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    await expect(scheduleRestTimerAlert(89.6)).resolves.toBe(true);
    now.mockRestore();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(REST_TIMER_ID);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: REST_TIMER_ID,
        trigger: { type: 'date', date: 1_089_600, channelId: CHANNELS.restTimer, delivery: 'alarmClock' },
      })
    );
  });

  it('skips when the time is up or there is no permission', async () => {
    await expect(scheduleRestTimerAlert(0)).resolves.toBe(false);
    Notifications.getPermissionsAsync.mockResolvedValue({ status: 'denied', canAskAgain: false });
    await expect(scheduleRestTimerAlert(60)).resolves.toBe(false);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('can be cancelled', async () => {
    await cancelRestTimerAlert();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(REST_TIMER_ID);
  });
});

it('cancelAllNotifications clears everything (sign-out)', async () => {
  await cancelAllNotifications();
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
});

describe('on web (Vercel demo)', () => {
  it('does nothing and reports unsupported', async () => {
    setOS('web');
    await configureNotifications();
    await expect(ensurePermission({ ask: true })).resolves.toBe('unsupported');
    await expect(applyReminderSettings({ enabled: true, time: '07:00' })).resolves.toBe('unsupported');
    await expect(scheduleRestTimerAlert(60)).resolves.toBe(false);
    await cancelAllNotifications();
    expect(Notifications.setNotificationHandler).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(Notifications.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  });
});

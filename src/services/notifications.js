import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { parseTimeOfDay } from '../utils/date';

/**
 * Local notifications only (no push server): a daily workout reminder and a "rest is over" alert.
 * Each uses a fixed identifier, so scheduling again replaces the previous one instead of stacking.
 * Not supported on web (the Vercel demo): every function becomes a harmless no-op there.
 */

export const REMINDER_ID = 'gymbuddy-daily-reminder';
export const REST_TIMER_ID = 'gymbuddy-rest-timer';
export const CHANNELS = { reminders: 'workout-reminders', restTimer: 'rest-timer' };

export const isSupported = () => Platform.OS !== 'web';

let configured = false;

/** Call once at app start: foreground display behaviour and Android channels. */
export async function configureNotifications() {
  if (!isSupported() || configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    /* eslint-disable import/namespace -- AndroidImportance is re-exported via a nested `export *` the lint rule cannot follow */
    await Notifications.setNotificationChannelAsync(CHANNELS.reminders, {
      name: 'Workout reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    await Notifications.setNotificationChannelAsync(CHANNELS.restTimer, {
      name: 'Rest timer',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
    /* eslint-enable import/namespace */
  }
}

/**
 * Current permission: 'granted' | 'denied' | 'undetermined' | 'unsupported'.
 * With ask: true the system prompt is shown if the user has not decided yet
 * (call it from a user action, e.g. turning reminders on).
 */
export async function ensurePermission({ ask = false } = {}) {
  if (!isSupported()) return 'unsupported';
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted' || !ask || current.canAskAgain === false) return current.status;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.status;
}

/** Schedule (or move) the daily reminder. Returns false if not possible. */
export async function scheduleDailyReminder(time) {
  const parsed = parseTimeOfDay(time);
  if (!isSupported() || !parsed) return false;
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: { title: 'Time to train', body: 'Your workout is waiting. Even a short session keeps your streak going.' },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: parsed.hour,
      minute: parsed.minute,
      channelId: CHANNELS.reminders,
    },
  });
  return true;
}

export async function cancelDailyReminder() {
  if (!isSupported()) return;
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
}

/**
 * Make the scheduled reminder match the user's settings. Never prompts for permission:
 * if it is not granted, the reminder is simply not scheduled.
 * Returns 'scheduled' | 'cancelled' | 'no_permission' | 'unsupported'.
 */
export async function applyReminderSettings({ enabled, time }) {
  if (!isSupported()) return 'unsupported';
  if (!enabled || !parseTimeOfDay(time)) {
    await cancelDailyReminder();
    return 'cancelled';
  }
  if ((await ensurePermission()) !== 'granted') {
    await cancelDailyReminder();
    return 'no_permission';
  }
  await scheduleDailyReminder(time);
  return 'scheduled';
}

/**
 * Alert when the rest period ends, even if the app is in the background.
 * Call again after pause/resume/+15 s with the new remaining time; it replaces the old alert.
 */
export async function scheduleRestTimerAlert(seconds) {
  if (!isSupported() || !(seconds >= 1)) return false;
  if ((await ensurePermission()) !== 'granted') return false;
  await Notifications.cancelScheduledNotificationAsync(REST_TIMER_ID);
  await Notifications.scheduleNotificationAsync({
    identifier: REST_TIMER_ID,
    content: { title: 'Rest is over', body: 'Time for your next set.' },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: Date.now() + seconds * 1000,
      channelId: CHANNELS.restTimer,
      // Android may hold back normal alarms for minutes to save battery, which is useless for a
      // 90 s rest. Needs USE_EXACT_ALARM (app.config.js). Ignored on iOS.
      delivery: 'alarmClock',
    },
  });
  return true;
}

export async function cancelRestTimerAlert() {
  if (!isSupported()) return;
  await Notifications.cancelScheduledNotificationAsync(REST_TIMER_ID);
}

/** On sign-out: no reminders for a signed-out user. */
export async function cancelAllNotifications() {
  if (!isSupported()) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export function __resetForTests() {
  configured = false;
}

import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSyncEngine } from './hooks/useSyncEngine';
import { useAuthDeepLinks } from './navigation/linking';
import { toNavigationTheme } from './navigation/navigationTheme';
import { RootNavigator } from './navigation/RootNavigator';
import { useAuthStore } from './store/authStore';
import { useBodyStatsStore } from './store/bodyStatsStore';
import { useExerciseStore } from './store/exerciseStore';
import { useRestTimerStore } from './store/restTimerStore';
import { useRoutineStore } from './store/routineStore';
import { useSetting, useSettingsStore } from './store/settingsStore';
import { useSyncStore } from './store/syncStore';
import { useWorkoutStore } from './store/workoutStore';
import { applyReminderSettings, cancelAllNotifications, configureNotifications } from './services/notifications';
import { clearSignedUrlCache } from './services/storage/photos';
import * as syncQueue from './services/sync/queue';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';

function AppContent() {
  const theme = useTheme();
  const init = useAuthStore((s) => s.init);
  const authStatus = useAuthStore((s) => s.status);

  const remindersEnabled = useSetting('reminders_enabled');
  const reminderTime = useSetting('reminder_time');

  useEffect(() => {
    init();
    configureNotifications();
  }, [init]);

  // Keep the scheduled daily reminder in line with the settings (also after they sync from another device).
  useEffect(() => {
    if (authStatus !== 'signedIn') return;
    applyReminderSettings({ enabled: remindersEnabled, time: reminderTime });
  }, [authStatus, remindersEnabled, reminderTime]);

  // Local data belongs to the signed-in user, so drop it when they sign out.
  useEffect(() => {
    if (authStatus !== 'signedOut') return;
    useExerciseStore.getState().reset();
    useRoutineStore.getState().reset();
    useWorkoutStore.getState().reset();
    useRestTimerStore.getState().clear();
    useBodyStatsStore.getState().reset();
    useSettingsStore.getState().reset();
    clearSignedUrlCache();
    cancelAllNotifications();
    useSyncStore.getState().reset();
    syncQueue.clear();
  }, [authStatus]);

  useSyncEngine(authStatus === 'signedIn');
  useAuthDeepLinks();

  return (
    <NavigationContainer theme={toNavigationTheme(theme)}>
      <RootNavigator />
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
    </NavigationContainer>
  );
}

export default function App() {
  const themePreference = useSetting('theme'); // System / Light / Dark, chosen in Settings
  return (
    <SafeAreaProvider>
      <ThemeProvider preference={themePreference}>
        <AppContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

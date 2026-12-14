import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useState } from 'react';
import { LoadingState } from '../components/states/LoadingState';
import { ResetPasswordScreen } from '../screens/auth/ResetPasswordScreen';
import { OnboardingScreen } from '../screens/onboarding/OnboardingScreen';
import { useAuthStore } from '../store/authStore';
import { useSetting, useSettingsStore } from '../store/settingsStore';
import { useSyncStore } from '../store/syncStore';
import { AuthStack } from './AuthStack';
import { MainTabs } from './MainTabs';

const Stack = createNativeStackNavigator();

/**
 * What a signed-in user sees: 'loading' | 'onboarding' | 'main'.
 *
 * Whether onboarding is done comes with the profile, so the first sign-in on a phone waits for the
 * first sync. If that fails the app opens anyway: logging a workout must never depend on the network.
 * Once open it stays open, so a profile that arrives late can't pull someone out of their workout;
 * onboarding is then offered at the next start.
 */
function useSignedInGate(signedIn) {
  const completed = useSetting('onboarding_completed');
  const hasProfile = useSettingsStore((s) => s.profile !== null || 'onboarding_completed' in s.pending);
  const syncedOrFailed = useSyncStore((s) => Boolean(s.lastSyncedAt || s.lastError));
  const [opened, setOpened] = useState(false);

  let gate = 'loading';
  if (opened || completed) gate = 'main';
  else if (hasProfile) gate = 'onboarding';
  else if (syncedOrFailed) gate = 'main';

  const nowOpen = signedIn && gate === 'main';
  if (nowOpen !== opened) setOpened(nowOpen);
  return gate;
}

/**
 * Auth gate. React Navigation swaps whole groups of screens when auth state changes,
 * so signed-out users can never navigate "back" into the app (and vice versa).
 */
export function RootNavigator() {
  const status = useAuthStore((s) => s.status);
  const isPasswordRecovery = useAuthStore((s) => s.isPasswordRecovery);
  const signedIn = status === 'signedIn';
  const gate = useSignedInGate(signedIn);

  if (status === 'initializing') return <LoadingState message="Starting GymBuddy…" />;
  if (signedIn && !isPasswordRecovery && gate === 'loading') return <LoadingState message="Getting your account…" />;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {signedIn && isPasswordRecovery ? (
        <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
      ) : signedIn && gate === 'onboarding' ? (
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      ) : signedIn ? (
        <Stack.Screen name="Main" component={MainTabs} />
      ) : (
        <Stack.Screen name="Auth" component={AuthStack} />
      )}
    </Stack.Navigator>
  );
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler, Platform } from 'react-native';
import { RootNavigator } from '../../navigation/RootNavigator';
import * as queue from '../../services/sync/queue';
import { useAuthStore } from '../../store/authStore';
import { selectSetting, useSettingsStore } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { ThemeProvider } from '../../theme/ThemeProvider';

jest.mock('../../services/sync/syncEngine', () => ({
  registerPullTarget: jest.fn(),
  registerPushHandler: jest.fn(),
  syncNow: jest.fn(async () => ({ ok: true })),
}));
jest.mock('../../services/supabase/repositories/exercises', () => ({ fetchExercises: jest.fn(async () => []) }));

const USER = 'user-1';
const SYNCED = '2026-12-01T00:00:00.000Z';
const profileRow = (extra = {}) => ({
  id: USER,
  display_name: 'Nazifa',
  unit_system: 'kg',
  theme: 'system',
  experience_level: 'beginner',
  goal: null,
  weekly_target: 3,
  reminders_enabled: false,
  reminder_time: null,
  onboarding_completed: false,
  updated_at: SYNCED,
  ...extra,
});
const setting = (key) => selectSetting(useSettingsStore.getState(), key);
const press = async (testID) => fireEvent.press(screen.getByTestId(testID));

async function renderApp(profile = profileRow()) {
  useSettingsStore.setState({ profile });
  if (profile) useSyncStore.setState({ lastSyncedAt: SYNCED });
  await render(
    <ThemeProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    </ThemeProvider>
  );
}

beforeEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
  queue.__resetForTests();
  useSettingsStore.getState().reset();
  useSyncStore.getState().reset();
  useAuthStore.setState({ status: 'signedIn', user: { id: USER }, isPasswordRecovery: false, error: null, notice: null });
});

describe('when onboarding shows', () => {
  it('shows for a new account', async () => {
    await renderApp();
    expect(screen.getByTestId('onboarding-step-0')).toBeTruthy();
  });

  it('does not show again once completed', async () => {
    await renderApp(profileRow({ onboarding_completed: true }));
    expect(screen.getByTestId('home-screen')).toBeTruthy();
  });

  it('waits for the profile on the first sign-in, then shows', async () => {
    await renderApp(null);
    expect(screen.getByText('Getting your account…')).toBeTruthy();
    await act(async () => useSettingsStore.setState({ profile: profileRow() }));
    expect(screen.getByTestId('onboarding-step-0')).toBeTruthy();
  });

  it('opens the app when the profile cannot load, and does not interrupt when it arrives later', async () => {
    await renderApp(null);
    await act(async () => useSyncStore.setState({ lastError: 'No connection' }));
    expect(screen.queryByTestId('onboarding-step-0')).toBeNull();
    expect(screen.getByText('Profile')).toBeTruthy(); // the tabs
    await act(async () => {
      useSettingsStore.setState({ profile: profileRow() });
      useSyncStore.setState({ lastSyncedAt: SYNCED, lastError: null });
    });
    expect(screen.queryByTestId('onboarding-step-0')).toBeNull();
    expect(screen.getByTestId('home-screen')).toBeTruthy();
  });

  it('is decided again for the next person who signs in', async () => {
    await renderApp(profileRow({ onboarding_completed: true }));
    await act(async () => {
      useAuthStore.setState({ status: 'signedOut', user: null });
      useSettingsStore.getState().reset();
    });
    expect(screen.getByTestId('login-screen')).toBeTruthy();
    await act(async () => {
      useSettingsStore.setState({ profile: profileRow({ id: 'user-2' }) });
      useAuthStore.setState({ status: 'signedIn', user: { id: 'user-2' } });
    });
    expect(screen.getByTestId('onboarding-step-0')).toBeTruthy();
  });
});

describe('answering', () => {
  it('saves every answer, queues it for sync and opens Home', async () => {
    await renderApp();
    await press('onboarding-next');

    expect(screen.getByTestId('step-progress').props.accessibilityLabel).toBe('Step 1 of 3');
    expect(screen.getByTestId('onboarding-next').props.accessibilityState.disabled).toBe(true); // nothing picked yet
    await press('goal-strength');
    expect(screen.getByTestId('goal-strength').props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId('goal-muscle').props.accessibilityState.checked).toBe(false);
    await press('onboarding-next');

    await press('experience-intermediate');
    await press('onboarding-next');
    expect(screen.getByText(/3 to 5 days a week/)).toBeTruthy();
    await press('units-lb');
    await press('weekly-target-inc');
    expect(setting('onboarding_completed')).toBe(false); // nothing saved until the end
    await press('onboarding-next');

    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    const [entry] = await queue.getAll();
    expect(entry).toMatchObject({
      table: 'profiles',
      payload: {
        id: USER,
        goal: 'strength',
        experience_level: 'intermediate',
        unit_system: 'lb',
        weekly_target: 4,
        onboarding_completed: true,
      },
    });
  });

  it('keeps answers when going back', async () => {
    await renderApp();
    await press('onboarding-next');
    await press('goal-muscle');
    await press('onboarding-next');
    await press('onboarding-back');
    expect(screen.getByTestId('goal-muscle').props.accessibilityState.checked).toBe(true);
  });

  it('skipping keeps the settings the account already has', async () => {
    await renderApp(profileRow({ unit_system: 'lb', weekly_target: 5, goal: 'weight_loss', experience_level: 'advanced' }));
    await press('onboarding-skip');
    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    expect([setting('unit_system'), setting('weekly_target'), setting('goal'), setting('experience_level')]).toEqual([
      'lb',
      5,
      'weight_loss',
      'advanced',
    ]);
  });

  it('says so when the answers cannot be saved, and lets the user try again', async () => {
    const { completeOnboarding } = useSettingsStore.getState();
    useSettingsStore.setState({ completeOnboarding: jest.fn(async () => Promise.reject(new Error('disk full'))) });
    await renderApp();
    await press('onboarding-skip');
    expect(await screen.findByTestId('onboarding-error')).toBeTruthy();
    useSettingsStore.setState({ completeOnboarding });
    await press('onboarding-skip');
    expect(await screen.findByTestId('home-screen')).toBeTruthy();
  });

  it("Android's back button goes one step back, and leaves the welcome step alone", async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const handlers = new Set();
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, fn) => {
      handlers.add(fn);
      return { remove: () => handlers.delete(fn) };
    });
    const pressBack = async () => act(async () => [...handlers].reverse().some((fn) => fn()));
    await renderApp();
    await press('onboarding-next');
    await pressBack();
    expect(screen.getByTestId('onboarding-step-0')).toBeTruthy();
    await pressBack(); // nothing of ours handles it, so Android closes the app
    expect(screen.getByTestId('onboarding-step-0')).toBeTruthy();
  });
});

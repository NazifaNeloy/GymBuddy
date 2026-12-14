import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ensurePermission } from '../../services/notifications';
import * as queue from '../../services/sync/queue';
import { syncNow } from '../../services/sync/syncEngine';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { confirmAction } from '../../utils/confirm';
import { ProfileSettingsScreen } from './ProfileSettingsScreen';

jest.mock('../../services/sync/syncEngine', () => ({
  registerPullTarget: jest.fn(),
  syncNow: jest.fn(async () => ({ ok: true })),
}));
jest.mock('../../services/notifications', () => ({
  ensurePermission: jest.fn(async () => 'granted'),
}));
jest.mock('../../utils/confirm', () => ({ confirmAction: jest.fn(async () => true) }));

const USER = 'user-1';
const profileRow = (extra = {}) => ({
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
  onboarding_completed: true,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  synced_at: '2026-12-01T00:00:00.000Z',
  ...extra,
});

async function renderScreen() {
  await render(
    <ThemeProvider>
      <ProfileSettingsScreen />
    </ThemeProvider>
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queue.__resetForTests();
  useAuthStore.setState({
    status: 'signedIn',
    user: { id: USER, email: 'athlete@example.com' },
    pending: null,
    error: null,
  });
  useSettingsStore.getState().reset();
  useSettingsStore.setState({ profile: profileRow() });
  useSyncStore.getState().reset();
});

describe('ProfileSettingsScreen states', () => {
  it('shows a loading state while settings are first downloading', async () => {
    useSettingsStore.setState({ profile: null });
    useSyncStore.setState({ isSyncing: true });
    await renderScreen();
    expect(screen.getByTestId('loading-state')).toBeTruthy();
  });

  it('shows an error with retry when settings cannot load', async () => {
    useSettingsStore.setState({ profile: null });
    useSyncStore.setState({ lastError: 'Network down' });
    await renderScreen();
    expect(screen.getByTestId('error-state')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(syncNow).toHaveBeenCalled();
  });

  it('shows an empty state with a sync action when nothing is on the phone yet', async () => {
    useSettingsStore.setState({ profile: null });
    await renderScreen();
    expect(screen.getByTestId('empty-state')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sync now'));
    expect(syncNow).toHaveBeenCalled();
  });

  it('still lets the user sign out when settings cannot load', async () => {
    useSettingsStore.setState({ profile: null });
    useSyncStore.setState({ lastError: 'Network down', pendingCount: 1 });
    const signOut = jest.fn(async () => ({ ok: true }));
    useAuthStore.setState({ signOut });
    await renderScreen();
    await fireEvent.press(screen.getByTestId('sign-out'));
    await waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(confirmAction).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("1 change hasn't synced yet") })
    );
  });
});

describe('ProfileSettingsScreen', () => {
  it('shows the signed-in email and the saved display name', async () => {
    await renderScreen();
    expect(screen.getByTestId('account-email').props.children).toBe('athlete@example.com');
    expect(screen.getByTestId('display-name-input').props.value).toBe('Nazifa');
  });

  it('saves a theme choice as a pending local edit', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('theme-dark'));
    expect(useSettingsStore.getState().pending.theme).toBe('dark');
  });

  it('saves a units choice', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('units-lb'));
    expect(useSettingsStore.getState().pending.unit_system).toBe('lb');
  });

  it('rejects an invalid reminder time and shows the error', async () => {
    useSettingsStore.setState({ profile: profileRow({ reminders_enabled: true, reminder_time: '18:00:00' }) });
    await renderScreen();
    const input = screen.getByTestId('reminder-time-input');
    expect(input.props.value).toBe('18:00');
    await fireEvent.changeText(input, '25:99');
    await fireEvent(screen.getByTestId('reminder-time-input'), 'blur');
    expect(await screen.findByText('Enter a time like 18:30.')).toBeTruthy();
    expect(useSettingsStore.getState().pending.reminder_time).toBeUndefined();
  });

  it('asks for notification permission when reminders are turned on', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('reminders-toggle'));
    await waitFor(() => expect(useSettingsStore.getState().pending.reminders_enabled).toBe(true));
    expect(ensurePermission).toHaveBeenCalledWith({ ask: true });
  });

  it('explains what to do and keeps reminders off when permission is denied', async () => {
    ensurePermission.mockResolvedValueOnce('denied');
    await renderScreen();
    await fireEvent.press(screen.getByTestId('reminders-toggle'));
    expect(await screen.findByText(/Turn them on in your phone settings/)).toBeTruthy();
    expect(useSettingsStore.getState().pending.reminders_enabled).toBeUndefined();
  });

  it('lets the user change the goal and experience from onboarding', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('goal-muscle'));
    await fireEvent.press(screen.getByTestId('experience-advanced'));
    expect(useSettingsStore.getState().pending).toMatchObject({ goal: 'muscle', experience_level: 'advanced' });
    expect(screen.getByTestId('goal-muscle').props.accessibilityState.selected).toBe(true);
  });

  it('warns about unsynced changes before signing out', async () => {
    useSyncStore.setState({ pendingCount: 2 });
    const signOut = jest.fn(async () => ({ ok: true }));
    useAuthStore.setState({ signOut });
    await renderScreen();
    await fireEvent.press(screen.getByTestId('sign-out'));
    await waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(confirmAction).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('2 changes') })
    );
  });

  it('announces a failed sign-out as an error', async () => {
    useAuthStore.setState({ error: 'Could not sign out.' });
    await renderScreen();
    expect(screen.getByTestId('auth-error').props.accessibilityRole).toBe('alert');
    expect(screen.getByText('Could not sign out.')).toBeTruthy();
  });

  it('does not sign out when the user cancels the confirmation', async () => {
    confirmAction.mockResolvedValueOnce(false);
    const signOut = jest.fn(async () => ({ ok: true }));
    useAuthStore.setState({ signOut });
    await renderScreen();
    await fireEvent.press(screen.getByTestId('sign-out'));
    await waitFor(() => expect(confirmAction).toHaveBeenCalled());
    expect(signOut).not.toHaveBeenCalled();
  });
});

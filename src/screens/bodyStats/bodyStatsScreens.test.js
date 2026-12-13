import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetInfo } from '@react-native-community/netinfo';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProgressStack } from '../../navigation/ProgressStack';
import { getSignedUrl, PhotoError, pickPhoto } from '../../services/storage/photos';
import * as queue from '../../services/sync/queue';
import { syncNow } from '../../services/sync/syncEngine';
import { useAuthStore } from '../../store/authStore';
import { PHOTO_QUEUE_TABLE, useBodyStatsStore } from '../../store/bodyStatsStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { useWorkoutStore } from '../../store/workoutStore';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { confirmAction } from '../../utils/confirm';
import { addDays, formatDate, todayKey } from '../../utils/date';

jest.mock('../../services/sync/syncEngine', () => ({
  registerPullTarget: jest.fn(),
  registerPushHandler: jest.fn(),
  syncNow: jest.fn(async () => ({ ok: true })),
}));
jest.mock('../../services/supabase/repositories/exercises', () => ({ fetchExercises: jest.fn(async () => []) }));
jest.mock('../../services/storage/photos', () => ({
  PhotoError: class PhotoError extends Error {
    constructor(code, message) {
      super(message);
      this.name = 'PhotoError';
    }
  },
  photoPath: (user, id) => `${user}/${id}.jpg`,
  pickPhoto: jest.fn(),
  getSignedUrl: jest.fn(async (path) => `https://signed/${path}`),
}));
jest.mock('../../utils/confirm', () => ({ confirmAction: jest.fn(async () => true) }));

const USER = 'user-1';
const TODAY = todayKey();
const navRef = createNavigationContainerRef();

const row = (id, daysAgo, extra = {}) => ({
  id,
  user_id: USER,
  measured_on: addDays(TODAY, -daysAgo),
  weight_kg: null,
  body_fat_pct: null,
  photo_path: null,
  notes: null,
  created_at: `2026-01-01T00:00:0${daysAgo % 10}.000Z`,
  updated_at: '2026-01-01T00:00:00.000Z',
  deleted_at: null,
  ...extra,
});
const seed = (rows, localPhotos = {}) =>
  useBodyStatsStore.setState({ entries: Object.fromEntries(rows.map((r) => [r.id, r])), localPhotos });
const liveEntries = () => Object.values(useBodyStatsStore.getState().entries).filter((e) => !e.deleted_at);
const route = () => navRef.getCurrentRoute().name;

/** Open a screen the way the app does: from the Progress root, so "back" works. */
async function open(name, params) {
  await render(
    <ThemeProvider>
      <NavigationContainer ref={navRef}>
        <ProgressStack />
      </NavigationContainer>
    </ThemeProvider>
  );
  await act(async () => navRef.navigate('BodyStats'));
  if (name !== 'BodyStats') await act(async () => navRef.navigate(name, params ?? {}));
}
const type = (testID, text) => fireEvent.changeText(screen.getByTestId(testID), text);
const press = (testID) => fireEvent.press(screen.getByTestId(testID));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queue.__resetForTests();
  useAuthStore.setState({ status: 'signedIn', user: { id: USER } });
  useWorkoutStore.getState().reset();
  useBodyStatsStore.getState().reset();
  useSettingsStore.getState().reset();
  useSyncStore.getState().reset();
  useSyncStore.setState({ lastSyncedAt: '2026-01-01T00:00:00.000Z' });
  useNetInfo.mockReturnValue({ isConnected: true, isInternetReachable: true });
});

describe('Body stats overview', () => {
  it('waits for the first sync before saying the log is empty', async () => {
    useSyncStore.setState({ lastSyncedAt: null });
    await open('BodyStats');
    expect(screen.getByTestId('loading-state')).toBeTruthy();
  });

  it('still lets the user log when the first sync failed', async () => {
    useSyncStore.setState({ lastSyncedAt: null, lastError: 'No connection' });
    await open('BodyStats');
    await fireEvent.press(screen.getByText('Try again'));
    expect(syncNow).toHaveBeenCalled();
    await press('add-entry');
    expect(route()).toBe('BodyStatForm');
  });

  it('is reachable from Progress without any workouts', async () => {
    await open('BodyStats');
    await act(async () => navRef.goBack());
    await press('open-body-stats');
    expect(route()).toBe('BodyStats');
    await fireEvent.press(screen.getByText('Add your first entry'));
    expect(route()).toBe('BodyStatForm');
  });

  it('shows the latest weight, 30-day change and body fat', async () => {
    seed([row('a', 20, { weight_kg: 74, body_fat_pct: 18.5 }), row('b', 1, { weight_kg: 72.3 })]);
    await open('BodyStats');
    expect(screen.getByTestId('stat-weight')).toHaveTextContent(/72\.3 kg/);
    expect(screen.getByTestId('stat-change')).toHaveTextContent(/−1\.7 kg/);
    expect(screen.getByTestId('stat-fat')).toHaveTextContent(/18\.5%/);
    expect(screen.getByLabelText(`${formatDate(addDays(TODAY, -20))}: 74 kg · 18.5% fat`)).toBeTruthy();
  });

  it('works for a log with photos only', async () => {
    seed([row('a', 1, { photo_path: 'user-1/p.jpg' })]);
    await open('BodyStats');
    expect(screen.getByTestId('photo-a')).toBeTruthy();
    expect(screen.queryByTestId('stat-weight')).toBeNull();
    expect(screen.queryByTestId('weight-chart')).toBeNull();
  });

  it('shows older entries on request', async () => {
    seed(Array.from({ length: 15 }, (_, i) => row(`e${i}`, i, { weight_kg: 70 })));
    await open('BodyStats');
    expect(screen.getAllByTestId(/^entry-/)).toHaveLength(10);
    await press('log-more');
    expect(screen.getAllByTestId(/^entry-/)).toHaveLength(15);
  });
});

describe('Body stats form', () => {
  it('saves a new entry on the phone, queues it and goes back', async () => {
    await open('BodyStatForm');
    await type('weight-input', '72,4');
    await type('fat-input', '18.5');
    await type('notes-input', 'Morning');
    await press('save-entry');
    await waitFor(() => expect(route()).toBe('BodyStats'));
    expect(liveEntries()).toEqual([
      expect.objectContaining({ weight_kg: 72.4, body_fat_pct: 18.5, notes: 'Morning', measured_on: TODAY, user_id: USER }),
    ]);
    expect((await queue.getAll()).map((e) => e.table)).toEqual(['body_stats']);
  });

  it('converts lb input to kg', async () => {
    useSettingsStore.setState({ pending: { unit_system: 'lb' } });
    await open('BodyStatForm');
    await type('weight-input', '160.4');
    await press('save-entry');
    await waitFor(() => expect(liveEntries()).toHaveLength(1));
    expect(liveEntries()[0].weight_kg).toBe(72.76);
  });

  it('explains mistakes in the unit being typed and saves nothing', async () => {
    useSettingsStore.setState({ pending: { unit_system: 'lb' } });
    await open('BodyStatForm');
    await press('save-entry');
    expect(await screen.findByText('Add a weight, body fat or a photo.')).toBeTruthy();
    await type('weight-input', '20');
    await press('save-entry');
    expect(await screen.findByText('Weight must be between 45 and 881 lb.')).toBeTruthy();
    await type('weight-input', '16o');
    await press('save-entry');
    expect(await screen.findByText(/Enter a number/)).toBeTruthy();
    await type('weight-input', '160');
    await type('date-input', addDays(TODAY, 1));
    await press('save-entry');
    expect(await screen.findByText("The date can't be in the future.")).toBeTruthy();
    expect(liveEntries()).toHaveLength(0);
    expect(route()).toBe('BodyStatForm');
  });

  it('does not change a weight the user did not touch', async () => {
    useSettingsStore.setState({ pending: { unit_system: 'lb' } });
    seed([row('a', 3, { weight_kg: 72.33 })]); // shown as 159.5 lb
    await open('BodyStatForm', { entryId: 'a' });
    expect(screen.getByTestId('weight-input').props.value).toBe('159.5');
    await type('notes-input', 'After holiday');
    await press('save-entry');
    await waitFor(() => expect(route()).toBe('BodyStats'));
    expect(liveEntries()[0]).toMatchObject({ weight_kg: 72.33, notes: 'After holiday' });
  });

  it('uploads a chosen photo before its entry, and ignores a cancelled picker', async () => {
    await open('BodyStatForm');
    pickPhoto.mockResolvedValueOnce(null);
    await press('photo-choose');
    expect(screen.queryByTestId('photo-preview')).toBeNull();
    pickPhoto.mockResolvedValueOnce({ uri: 'file:///p.jpg', mimeType: 'image/jpeg' });
    await press('photo-choose');
    expect(await screen.findByTestId('photo-preview')).toBeTruthy();
    await press('save-entry');
    await waitFor(() => expect(liveEntries()).toHaveLength(1));
    expect((await queue.getAll()).map((e) => e.table)).toEqual([PHOTO_QUEUE_TABLE, 'body_stats']);
  });

  it('shows why the camera could not be used', async () => {
    pickPhoto.mockRejectedValueOnce(new PhotoError('permission_denied', 'Allow camera access in Settings.'));
    await open('BodyStatForm');
    await press('photo-take');
    expect(pickPhoto).toHaveBeenCalledWith('camera');
    expect(await screen.findByText('Allow camera access in Settings.')).toBeTruthy();
  });

  it('keeps the stored photo unless it is removed', async () => {
    seed([row('a', 1, { weight_kg: 70, photo_path: 'user-1/p.jpg' })]);
    await open('BodyStatForm', { entryId: 'a' });
    await type('weight-input', '71');
    await press('save-entry');
    await waitFor(() => expect(liveEntries()[0].weight_kg).toBe(71));
    expect(liveEntries()[0].photo_path).toBe('user-1/p.jpg');

    await act(async () => navRef.navigate('BodyStatForm', { entryId: 'a' }));
    await press('photo-remove');
    expect(screen.queryByTestId('photo-stored')).toBeNull();
    await press('save-entry');
    await waitFor(() => expect(liveEntries()[0].photo_path).toBeNull());
  });

  it('deletes only after confirmation', async () => {
    seed([row('a', 1, { weight_kg: 70 })]);
    await open('BodyStatForm', { entryId: 'a' });
    confirmAction.mockResolvedValueOnce(false);
    await press('delete-entry');
    expect(liveEntries()).toHaveLength(1);
    await press('delete-entry');
    await waitFor(() => expect(liveEntries()).toHaveLength(0));
    expect(route()).toBe('BodyStats');
  });

  it('handles an entry deleted on another device', async () => {
    await open('BodyStatForm', { entryId: 'missing' });
    expect(screen.getByText('This entry is gone')).toBeTruthy();
  });
});

describe('Photo viewer', () => {
  const rows = [
    row('old', 9, { photo_path: 'user-1/old.jpg', weight_kg: 74 }),
    row('new', 1, { photo_path: 'user-1/new.jpg' }),
  ];

  it('steps through the photos by date', async () => {
    seed(rows);
    await open('PhotoViewer', { entryId: 'new' });
    expect(screen.getByText('Photo 2 of 2')).toBeTruthy();
    expect(screen.getByTestId('photo-newer').props.accessibilityState.disabled).toBe(true);
    await press('photo-older');
    expect(screen.getByTestId('photo-caption')).toHaveTextContent(`${formatDate(addDays(TODAY, -9))} · 74 kg`);
    expect((await screen.findByLabelText(/^Progress photo/)).props.source.uri).toBe('https://signed/user-1/old.jpg');
  });

  it('shows a photo from the phone while its upload is waiting', async () => {
    seed(rows, { 'user-1/new.jpg': 'file:///new.jpg' });
    await open('PhotoViewer', { entryId: 'new' });
    expect(screen.getByLabelText(/^Progress photo/).props.source.uri).toBe('file:///new.jpg');
  });

  it('offers a retry when the photo cannot be loaded', async () => {
    seed(rows);
    getSignedUrl.mockResolvedValue(null);
    await open('PhotoViewer', { entryId: 'new' });
    expect((await screen.findAllByText("Photo couldn't load")).length).toBeGreaterThan(0);
    getSignedUrl.mockImplementation(async (path) => `https://signed/${path}`);
    await fireEvent.press(screen.getByText('Try again'));
    expect((await screen.findByLabelText(/^Progress photo/)).props.source.uri).toBe('https://signed/user-1/new.jpg');
  });

  it('says so when offline, and recovers when the connection returns', async () => {
    seed(rows);
    useNetInfo.mockReturnValue({ isConnected: false, isInternetReachable: false });
    getSignedUrl.mockResolvedValue(null);
    await open('PhotoViewer', { entryId: 'new' });
    expect((await screen.findAllByText('Go online to see this photo')).length).toBeGreaterThan(0);
    useNetInfo.mockReturnValue({ isConnected: true, isInternetReachable: true });
    getSignedUrl.mockImplementation(async (path) => `https://signed/${path}`);
    await press('photo-older'); // any re-render picks up the new network state
    expect((await screen.findByLabelText(/^Progress photo/)).props.source.uri).toBe('https://signed/user-1/old.jpg');
  });
});

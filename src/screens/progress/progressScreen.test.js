import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { syncNow } from '../../services/sync/syncEngine';
import { useExerciseStore } from '../../store/exerciseStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { useWorkoutStore } from '../../store/workoutStore';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { addDays, startOfWeekKey, todayKey } from '../../utils/date';
import { ProgressScreen } from './ProgressScreen';

jest.mock('../../services/sync/syncEngine', () => ({
  registerPullTarget: jest.fn(),
  registerPushHandler: jest.fn(),
  syncNow: jest.fn(async () => ({ ok: true })),
}));
jest.mock('../../services/supabase/repositories/exercises', () => ({ fetchExercises: jest.fn(async () => []) }));

const Tab = createBottomTabNavigator();

async function renderProgress() {
  await render(
    <ThemeProvider>
      <NavigationContainer>
        <Tab.Navigator initialRouteName="ProgressTab" screenOptions={{ headerShown: false }}>
          <Tab.Screen name="ProgressTab" component={ProgressScreen} />
          <Tab.Screen name="WorkoutTab">{() => <Text>workout tab</Text>}</Tab.Screen>
        </Tab.Navigator>
      </NavigationContainer>
    </ThemeProvider>
  );
}

const today = todayKey();
const lastWeek = addDays(startOfWeekKey(today), -7);
const iso = (key) => new Date(`${key}T12:00:00`).toISOString();

const workout = (id, day) => ({ id, name: id, started_at: iso(day), ended_at: iso(day), deleted_at: null });
const set = (id, workoutId, exerciseId, weight, reps) => ({
  id,
  workout_id: workoutId,
  exercise_id: exerciseId,
  exercise_order: 0,
  set_number: 1,
  weight_kg: weight,
  reps,
  is_warmup: false,
  completed_at: iso(today),
  deleted_at: null,
});
const record = (id, exerciseId, type, value, extra = {}) => ({
  id,
  exercise_id: exerciseId,
  record_type: type,
  value,
  weight_kg: null,
  reps: null,
  achieved_at: iso(today),
  deleted_at: null,
  ...extra,
});
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));

function seedHistory() {
  useWorkoutStore.setState({
    workouts: byId([workout('w1', lastWeek), workout('w2', today)]),
    sets: byId([
      set('s1', 'w1', 'bench', 60, 10), // e1RM 80, volume 600
      set('s2', 'w2', 'bench', 90, 10), // e1RM 120, volume 900
      set('s3', 'w1', 'squat', 100, 3), // e1RM 110, volume 300
    ]),
    personalRecords: byId([
      record('r1', 'bench', 'max_weight', 90, { reps: 10 }),
      record('r2', 'bench', 'max_volume', 900),
    ]),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  useWorkoutStore.getState().reset();
  useSettingsStore.getState().reset();
  useSyncStore.getState().reset();
  useSyncStore.setState({ lastSyncedAt: iso(today) });
  useExerciseStore.setState({
    items: [
      { id: 'bench', name: 'Bench Press' },
      { id: 'squat', name: 'Back Squat' },
    ],
    lastFetchedAt: Date.now(),
    status: 'ready',
  });
});

describe('Progress screen states', () => {
  it('waits for the first sync before saying there is nothing', async () => {
    useSyncStore.setState({ lastSyncedAt: null });
    await renderProgress();
    expect(screen.getByTestId('loading-state')).toBeTruthy();
  });

  it('offers a retry when the first sync failed', async () => {
    useSyncStore.setState({ lastSyncedAt: null, lastError: 'No connection' });
    await renderProgress();
    await fireEvent.press(screen.getByText('Try again'));
    expect(syncNow).toHaveBeenCalled();
  });

  it('sends a new user to the workout tab', async () => {
    await renderProgress();
    await fireEvent.press(screen.getByText('Start a workout'));
    expect(screen.getByText('workout tab')).toBeTruthy();
  });

  it('shows local history even when syncing fails', async () => {
    seedHistory();
    useSyncStore.setState({ lastSyncedAt: null, lastError: 'No connection' });
    await renderProgress();
    expect(screen.getByTestId('progress-screen')).toBeTruthy();
  });
});

describe('Progress screen', () => {
  beforeEach(seedHistory);

  it('shows streaks against the weekly target and the workout total', async () => {
    await renderProgress();
    expect(within(screen.getByTestId('stat-workouts')).getByText('2')).toBeTruthy();
    expect(within(screen.getByTestId('stat-week-streak')).getByText('This week 1, goal 3')).toBeTruthy();
  });

  it('switches the 1RM chart between exercises, latest trained first', async () => {
    await renderProgress();
    expect(screen.getByText('Bench Press: estimated 1RM')).toBeTruthy();
    expect(screen.getByTestId('e1rm-chart-value')).toHaveTextContent('120 kg');
    await fireEvent.press(screen.getByTestId('strength-squat'));
    expect(screen.getByText('Back Squat: estimated 1RM')).toBeTruthy();
    expect(screen.getByTestId('e1rm-chart-value')).toHaveTextContent('110 kg');
  });

  it('lists personal records with their reps', async () => {
    await renderProgress();
    const card = within(screen.getByTestId('record-bench'));
    expect(card.getByText('90 kg × 10')).toBeTruthy();
    expect(card.getByText('900 kg')).toBeTruthy();
  });

  it('shows every weight in lb when the user chose lb', async () => {
    useSettingsStore.setState({ pending: { unit_system: 'lb' } });
    await renderProgress();
    expect(screen.getByTestId('volume-chart-value')).toHaveTextContent('1,984 lb');
    expect(screen.getByTestId('e1rm-chart-value')).toHaveTextContent('265 lb');
    expect(within(screen.getByTestId('record-bench')).getByText('198.4 lb × 10')).toBeTruthy();
  });

  it('explains missing strength data and records for bodyweight-only training', async () => {
    useWorkoutStore.setState({ sets: byId([set('s1', 'w2', 'bench', 0, 10)]), personalRecords: {} });
    await renderProgress();
    expect(screen.getByTestId('strength-empty')).toBeTruthy();
    expect(screen.getByTestId('records-empty')).toBeTruthy();
    expect(screen.getByTestId('volume-chart-value')).toHaveTextContent('0 kg');
  });

  it('previews six exercises with records and expands on request', async () => {
    useWorkoutStore.setState({
      personalRecords: byId(Array.from({ length: 8 }, (_, i) => record(`r${i}`, `ex${i}`, 'max_reps', 10))),
    });
    await renderProgress();
    expect(screen.getAllByTestId(/^record-/)).toHaveLength(6);
    await fireEvent.press(screen.getByText('Show all 8 exercises'));
    expect(screen.getAllByTestId(/^record-/)).toHaveLength(8);
  });
});

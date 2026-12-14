import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { MainTabs } from '../../navigation/MainTabs';
import * as queue from '../../services/sync/queue';
import { syncNow } from '../../services/sync/syncEngine';
import { useAuthStore } from '../../store/authStore';
import { useExerciseStore } from '../../store/exerciseStore';
import { useRoutineStore } from '../../store/routineStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { selectActiveWorkout, useWorkoutStore } from '../../store/workoutStore';
import { ThemeProvider } from '../../theme/ThemeProvider';

jest.mock('../../services/sync/syncEngine', () => ({
  registerPullTarget: jest.fn(),
  registerPushHandler: jest.fn(),
  syncNow: jest.fn(async () => ({ ok: true })),
}));
jest.mock('../../services/supabase/repositories/exercises', () => ({ fetchExercises: jest.fn(async () => []) }));

const USER = 'user-1';
const NOW = new Date(2026, 11, 16, 12); // Wednesday 16 Dec 2026
const at = (d, h = 10) => new Date(2026, 11, d, h).toISOString();
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));

const exercises = ['Bench Press', 'Barbell Row', 'Back Squat', 'Plank', 'Curl', 'Lunge'].map((name, i) => ({
  id: `ex${i}`,
  name,
  primary_muscle: 'chest',
  secondary_muscles: [],
  tracking: name === 'Plank' ? 'duration' : 'weight_reps',
}));
const ppl = { id: 'ppl', user_id: USER, name: 'My PPL', days: ['Push', 'Pull', 'Legs'], updated_at: at(1), deleted_at: null };
const row = (day, position, exercise, extra = {}) => ({
  id: `${day}-${position}`,
  routine_id: 'ppl',
  exercise_id: `ex${exercise}`,
  day_index: day,
  position,
  target_sets: 3,
  target_reps_min: 8,
  target_reps_max: 12,
  rest_seconds: 90,
  deleted_at: null,
  ...extra,
});
const workout = (id, day, extra = {}) => ({
  id,
  user_id: USER,
  name: id,
  routine_id: 'ppl',
  routine_day_index: 0,
  started_at: at(day),
  ended_at: at(day, 11),
  deleted_at: null,
  ...extra,
});
const set = (id, workoutId, weight_kg, reps) => ({
  id,
  workout_id: workoutId,
  exercise_id: 'ex0',
  exercise_order: 0,
  set_number: 1,
  weight_kg,
  reps,
  is_warmup: false,
  completed_at: at(14),
  deleted_at: null,
});

const seedRoutine = () =>
  useRoutineStore.setState({
    routines: { ppl },
    routineExercises: byId([row(0, 0, 0), row(1, 0, 1), row(1, 1, 3, { target_reps_min: 30, target_reps_max: 30 }), row(2, 0, 2)]),
  });

async function renderHome() {
  await render(
    <ThemeProvider>
      <NavigationContainer>
        <MainTabs />
      </NavigationContainer>
    </ThemeProvider>
  );
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queue.__resetForTests();
  useWorkoutStore.getState().reset();
  useRoutineStore.getState().reset();
  useSettingsStore.getState().reset();
  useSyncStore.getState().reset();
  useSyncStore.setState({ lastSyncedAt: at(16) });
  useExerciseStore.setState({ items: exercises, lastFetchedAt: Date.now(), status: 'ready', error: null });
  useAuthStore.setState({ status: 'signedIn', user: { id: USER, email: 'athlete@example.com' }, error: null, notice: null });
});
afterEach(() => jest.useRealTimers());

describe('states', () => {
  it('waits for the first sync before deciding there is nothing to show', async () => {
    useSyncStore.getState().reset();
    await renderHome();
    expect(screen.getByText('Loading your day…')).toBeTruthy();
    await act(async () => useSyncStore.setState({ lastSyncedAt: at(16) }));
    expect(screen.getByTestId('today-no-plan')).toBeTruthy();
  });

  it('offers a retry when the first sync fails, and shows that it is trying again', async () => {
    useSyncStore.setState({ lastSyncedAt: null, lastError: 'Network down' });
    await renderHome();
    expect(screen.getByText('Network down')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(syncNow).toHaveBeenCalled();
    await act(async () => useSyncStore.setState({ isSyncing: true }));
    expect(screen.getByText('Loading your day…')).toBeTruthy();
  });

  it('shows data saved on the phone even if syncing fails', async () => {
    seedRoutine();
    useSyncStore.setState({ lastSyncedAt: null, lastError: 'Network down' });
    await renderHome();
    expect(screen.getByTestId('today-plan')).toBeTruthy();
  });

  it('sends a new user to the routines', async () => {
    await renderHome();
    expect(screen.getByTestId('week-goal')).toHaveTextContent('0 of 3 days');
    expect(screen.getByTestId('week-days').props.accessibilityLabel).toBe('No workouts yet this week');
    await fireEvent.press(screen.getByTestId('browse-routines'));
    expect(await screen.findByTestId('routine-list-screen')).toBeTruthy();
  });
});

describe('greeting', () => {
  it('uses the display name and never the email address', async () => {
    await renderHome();
    expect(screen.getByText('Welcome back')).toBeTruthy();
    expect(screen.getByText('Wednesday, 16 Dec')).toBeTruthy();
    expect(screen.queryByText(/athlete@example/)).toBeNull();
    await act(async () => useSettingsStore.setState({ pending: { display_name: 'Nazifa' } }));
    expect(screen.getByText('Hi, Nazifa')).toBeTruthy();
  });

  it('shows a one-time message until the user leaves Home', async () => {
    useAuthStore.setState({ notice: 'Your password has been updated.' });
    await renderHome();
    expect(screen.getByText('Your password has been updated.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Profile'));
    expect(useAuthStore.getState().notice).toBeNull();
  });
});

describe("today's workout", () => {
  it('suggests the day after the last one and starts it', async () => {
    seedRoutine();
    useWorkoutStore.setState({ workouts: byId([workout('push', 14)]) });
    await renderHome();
    const card = within(screen.getByTestId('today-plan'));
    expect(card.getByText("Today's workout")).toBeTruthy();
    expect(card.getByText('Pull')).toBeTruthy();
    expect(card.getByText('My PPL · 2 exercises')).toBeTruthy();
    expect(card.getByText('3 × 8–12')).toBeTruthy();
    expect(card.getByText('3 × 30 sec')).toBeTruthy();

    await fireEvent.press(card.getByTestId('start-planned-workout'));
    expect(await screen.findByTestId('active-workout-screen')).toBeTruthy();
    expect(selectActiveWorkout(useWorkoutStore.getState())).toMatchObject({
      routine_id: 'ppl',
      routine_day_index: 1,
      name: 'My PPL · Pull',
    });
  });

  it('offers the next one more quietly after training today', async () => {
    seedRoutine();
    useWorkoutStore.setState({ workouts: byId([workout('push', 16)]) });
    await renderHome();
    expect(screen.getByTestId('trained-today')).toBeTruthy();
    expect(screen.getByText('Next workout')).toBeTruthy();
    expect(screen.queryByText("Today's workout")).toBeNull();
  });

  it('resumes a workout in progress instead of suggesting another', async () => {
    seedRoutine();
    useWorkoutStore.setState({ workouts: byId([workout('My PPL · Push', 16, { ended_at: null })]) });
    await renderHome();
    expect(screen.queryByTestId('today-plan')).toBeNull();
    await fireEvent.press(within(screen.getByTestId('today-active')).getByTestId('resume-workout'));
    expect(await screen.findByTestId('active-workout-screen')).toBeTruthy();
  });

  it('says so when the workout cannot be started', async () => {
    seedRoutine();
    const { startWorkout } = useWorkoutStore.getState();
    useWorkoutStore.setState({ startWorkout: jest.fn(async () => Promise.reject(new Error('disk full'))) });
    await renderHome();
    await fireEvent.press(screen.getByTestId('start-planned-workout'));
    expect(await screen.findByTestId('home-error')).toBeTruthy();
    useWorkoutStore.setState({ startWorkout });
  });

  it('shortens a long exercise list', async () => {
    useRoutineStore.setState({ routines: { ppl }, routineExercises: byId([0, 1, 2, 3, 4, 5].map((n) => row(0, n, n))) });
    await renderHome();
    expect(screen.getByText('+2 more')).toBeTruthy();
    expect(screen.queryByText('Curl')).toBeNull();
  });
});

describe('this week', () => {
  beforeEach(() => {
    useWorkoutStore.setState({
      workouts: byId([workout('sun', 13), workout('mon', 14), workout('tue', 15)]),
      sets: byId([set('s0', 'sun', 100, 10), set('s1', 'mon', 60, 10), set('s2', 'tue', 30, 10)]),
    });
  });

  it('shows trained days, totals and streaks', async () => {
    await renderHome();
    expect(screen.getByTestId('week-days').props.accessibilityLabel).toBe('Trained on Monday, Tuesday');
    expect(screen.getByTestId('week-goal')).toHaveTextContent('2 of 3 days');
    expect(screen.getByTestId('week-workouts')).toHaveTextContent('2');
    expect(screen.getByTestId('week-sets')).toHaveTextContent('2');
    expect(screen.getByTestId('week-volume')).toHaveTextContent('900 kg');
    expect(within(screen.getByTestId('home-day-streak')).getByText('3 days')).toBeTruthy();
  });

  it('follows the weekly goal and unit from Profile', async () => {
    useSettingsStore.setState({ pending: { weekly_target: 2, unit_system: 'lb' } });
    await renderHome();
    expect(screen.getByTestId('week-goal')).toHaveTextContent('Weekly goal reached');
    expect(screen.getByTestId('week-volume')).toHaveTextContent('1,984 lb');
    expect(within(screen.getByTestId('home-week-streak')).getByText('1 week')).toBeTruthy();
  });
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { createRef } from 'react';
import { MainTabs } from '../../navigation/MainTabs';
import * as queue from '../../services/sync/queue';
import { useAuthStore } from '../../store/authStore';
import { useExerciseStore } from '../../store/exerciseStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { selectWorkoutExercises, useWorkoutStore } from '../../store/workoutStore';
import { ThemeProvider } from '../../theme/ThemeProvider';

jest.mock('../../services/sync/syncEngine', () => ({
  registerPullTarget: jest.fn(),
  registerPushHandler: jest.fn(),
  syncNow: jest.fn(async () => ({ ok: true })),
}));
jest.mock('../../services/supabase/repositories/exercises', () => ({ fetchExercises: jest.fn(async () => []) }));

const USER = 'user-1';
const store = () => useWorkoutStore.getState();
const at = (day, hour = 10, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
const exercise = (id, name, tracking = 'weight_reps') => ({ id, name, primary_muscle: 'chest', secondary_muscles: [], tracking });

/** Log a finished workout through the real store: log = [[exerciseId, [[kg, reps, isWarmup]]]]. */
async function train(day, log) {
  const id = await store().startWorkout({}, { userId: USER, now: at(day) });
  for (const [exerciseId, sets] of log) {
    const order = await store().addExercise(id, exerciseId, { now: at(day) });
    for (let i = 1; i < sets.length; i += 1) await store().addSet(id, order, { now: at(day) });
    const rows = selectWorkoutExercises(store(), id)[order].sets;
    for (const [i, [value, reps, is_warmup = false]] of sets.entries()) {
      const patch = exerciseId === 'plank' ? { duration_seconds: value } : { weight_kg: value, reps, is_warmup };
      await store().updateSet(rows[i].id, patch, { now: at(day) });
      await store().toggleSetComplete(rows[i].id, { now: at(day, 10, 30) });
    }
  }
  const { newRecords } = await store().finishWorkout(id, { now: at(day, 10, 45) });
  return { workoutId: id, newRecords };
}

const nav = createRef();
async function renderSummary(params) {
  await render(
    <ThemeProvider>
      <NavigationContainer ref={nav}>
        <MainTabs />
      </NavigationContainer>
    </ThemeProvider>
  );
  await act(async () => nav.current.navigate('WorkoutTab', { screen: 'WorkoutSummary', initial: false, params }));
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queue.__resetForTests();
  store().reset();
  useSettingsStore.getState().reset();
  useSyncStore.getState().reset();
  useSyncStore.setState({ lastSyncedAt: at(1) });
  useAuthStore.setState({ status: 'signedIn', user: { id: USER }, error: null, notice: null });
  useExerciseStore.setState({
    items: [exercise('bench', 'Bench Press'), exercise('squat', 'Back Squat'), exercise('plank', 'Plank', 'duration')],
    lastFetchedAt: Date.now(),
    status: 'ready',
    error: null,
  });
});

it('shows totals and every set, warm-ups marked and left out of the volume', async () => {
  await renderSummary(await train(14, [['bench', [[20, 10, true], [60, 10], [60, 8]]], ['plank', [[45]]]]));
  expect(screen.getByText('Quick workout · Monday, 14 Dec')).toBeTruthy();
  expect(within(screen.getByTestId('summary-time')).getByText('45:00')).toBeTruthy();
  expect(within(screen.getByTestId('summary-exercises')).getByText('2')).toBeTruthy();
  expect(within(screen.getByTestId('summary-volume')).getByText('1,080 kg')).toBeTruthy();
  const list = within(screen.getByTestId('summary-sets-list'));
  expect(list.getByText('20 kg × 10 (warm-up) · 60 kg × 10 · 60 kg × 8')).toBeTruthy();
  expect(list.getByText('45 sec')).toBeTruthy();
});

it('keeps a first time short instead of calling everything a record', async () => {
  await renderSummary(await train(14, [['bench', [[60, 10]]], ['squat', [[80, 5]]]]));
  expect(within(screen.getByTestId('first-times')).getByText('Bench Press, Back Squat')).toBeTruthy();
  expect(screen.queryByText('New personal records')).toBeNull();
});

it('shows beaten records with the value before', async () => {
  await train(12, [['bench', [[60, 10]]]]);
  await renderSummary(await train(14, [['bench', [[62.5, 8]]], ['squat', [[80, 5]]]]));
  const card = within(screen.getByTestId('new-records-bench'));
  expect(card.getByText('62.5 kg × 8')).toBeTruthy();
  expect(card.getByText('was 60 kg')).toBeTruthy();
  expect(card.queryByText('Most reps')).toBeNull(); // 8 reps did not beat 10
  expect(within(screen.getByTestId('first-times')).getByText('Back Squat')).toBeTruthy();
});

it('shows neither section when nothing was beaten', async () => {
  await train(12, [['bench', [[60, 10]]]]);
  await renderSummary(await train(14, [['bench', [[50, 5]]]]));
  expect(screen.queryByText('New personal records')).toBeNull();
  expect(screen.queryByTestId('first-times')).toBeNull();
});

it('uses lb and the weekly goal from Profile', async () => {
  useSettingsStore.setState({ pending: { unit_system: 'lb', weekly_target: 1 } });
  await renderSummary(await train(14, [['bench', [[61.23, 8]]]]));
  expect(screen.getByText('135 lb × 8')).toBeTruthy();
  expect(screen.getByText('✓ You reached your weekly goal!')).toBeTruthy();
});

it('Done goes Home and leaves the Workout tab on the routines', async () => {
  await renderSummary(await train(14, [['bench', [[60, 10]]]]));
  expect(screen.getByTestId('summary-week')).toHaveTextContent('1 of 3 days done this week');
  await fireEvent.press(screen.getByTestId('summary-done'));
  expect(await screen.findByTestId('home-screen')).toBeTruthy();
  await fireEvent.press(screen.getByText('Workout'));
  expect(await screen.findByTestId('routine-list-screen')).toBeTruthy();
  expect(screen.queryByTestId('workout-summary-screen')).toBeNull();
});

it('opens Progress', async () => {
  await renderSummary(await train(14, [['bench', [[60, 10]]]]));
  await fireEvent.press(screen.getByTestId('summary-progress'));
  expect(await screen.findByTestId('progress-screen')).toBeTruthy();
});

it('explains when there is no finished workout to show', async () => {
  await renderSummary({ workoutId: 'gone' });
  expect(screen.getByTestId('summary-not-found')).toBeTruthy();
  await fireEvent.press(screen.getByText('Back to routines'));
  expect(await screen.findByTestId('routine-list-screen')).toBeTruthy();
});

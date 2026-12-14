import { NavigationContainer } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { WorkoutStack } from '../../navigation/WorkoutStack';
import * as queue from '../../services/sync/queue';
import { useAuthStore } from '../../store/authStore';
import { useExerciseStore } from '../../store/exerciseStore';
import { useRestTimerStore } from '../../store/restTimerStore';
import { useRoutineStore } from '../../store/routineStore';
import { useSettingsStore } from '../../store/settingsStore';
import { selectActiveWorkout, selectHistory, useWorkoutStore } from '../../store/workoutStore';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { confirmAction } from '../../utils/confirm';
import { getRemainingSeconds } from '../../utils/restTimer';
import { fetchExercises } from '../../services/supabase/repositories/exercises';

jest.mock('../../services/sync/syncEngine', () => ({
  registerPullTarget: jest.fn(),
  syncNow: jest.fn(async () => ({ ok: true })),
}));
jest.mock('../../services/supabase/repositories/exercises', () => ({ fetchExercises: jest.fn(async () => []) }));
jest.mock('../../utils/confirm', () => ({ confirmAction: jest.fn(async () => true) }));

const USER = 'user-1';
const T0 = '2026-11-27T10:00:00.000Z';
const ex = (id, name, extra = {}) => ({
  id,
  name,
  primary_muscle: 'chest',
  secondary_muscles: [],
  equipment: 'barbell',
  category: 'compound',
  tracking: 'weight_reps',
  ...extra,
});
const exercises = [
  ex('bench', 'Barbell Bench Press'),
  ex('squat', 'Back Squat', { primary_muscle: 'quads' }),
  ex('plank', 'Plank', { primary_muscle: 'core', tracking: 'duration', category: 'isolation' }),
];
const template = {
  id: 'tpl',
  user_id: null,
  name: 'Full Body',
  description: 'Starter plan',
  days: ['Full Body'],
  source_template_id: null,
  updated_at: T0,
  deleted_at: null,
};
const templateRow = {
  id: 'tpl-1',
  routine_id: 'tpl',
  user_id: null,
  exercise_id: 'squat',
  day_index: 0,
  position: 0,
  target_sets: 3,
  target_reps_min: 8,
  target_reps_max: 12,
  rest_seconds: 90,
  notes: null,
  updated_at: T0,
  deleted_at: null,
};

const workoutState = () => useWorkoutStore.getState();

async function renderWorkout() {
  await render(
    <ThemeProvider>
      <NavigationContainer>
        <WorkoutStack />
      </NavigationContainer>
    </ThemeProvider>
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  Notifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' });
  await AsyncStorage.clear();
  queue.__resetForTests();
  useWorkoutStore.getState().reset();
  useRoutineStore.getState().reset();
  await useRestTimerStore.getState().clear();
  useSettingsStore.getState().reset();
  useRoutineStore.setState({
    routines: { tpl: template },
    routineExercises: { 'tpl-1': templateRow },
    status: 'ready',
  });
  useExerciseStore.setState({ items: exercises, lastFetchedAt: Date.now(), status: 'ready', error: null });
  useAuthStore.setState({ status: 'signedIn', user: { id: USER } });
});

describe('starting and logging an empty workout', () => {
  it('adds an exercise, logs a set offline-first and finishes into history', async () => {
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('start-empty-workout'));
    expect(await screen.findByTestId('workout-empty')).toBeTruthy();

    // Empty state CTA opens the picker, which returns to the workout.
    await fireEvent.press(screen.getByText('Add exercise'));
    await screen.findByTestId('exercise-picker-screen');
    await fireEvent.press(screen.getByTestId('pick-bench'));
    await fireEvent.press(screen.getByTestId('picker-done'));
    await screen.findByTestId('active-workout-screen');
    expect(await screen.findByText('Barbell Bench Press')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('exercise-0-set-1-weight'), '60');
    await fireEvent.changeText(screen.getByTestId('exercise-0-set-1-reps'), '10');
    await fireEvent.press(screen.getByTestId('exercise-0-set-1-done'));

    expect(screen.getByTestId('stat-sets')).toHaveTextContent('1/1');
    expect(screen.getByTestId('stat-volume')).toHaveTextContent('600 kg');
    expect(screen.getByTestId('exercise-0-set-1-done').props.accessibilityState).toEqual({ checked: true });

    await fireEvent.press(screen.getByTestId('finish-workout'));
    expect(confirmAction).toHaveBeenCalledWith(expect.objectContaining({ title: 'Finish workout?' }));
    await screen.findByTestId('workout-summary-screen');
    expect(selectActiveWorkout(workoutState())).toBeNull();
    expect(useRestTimerStore.getState().timer.status).toBe('idle'); // no rest after the last set

    const [done] = selectHistory(workoutState());
    expect(done).toMatchObject({ name: 'Quick workout', user_id: USER });
    const q = await queue.getAll();
    expect(q[0].table).toBe('workouts');
    expect(q.find((e) => e.table === 'workout_sets').payload).toMatchObject({ weight_kg: 60, reps: 10 });
  });

  it('adds and removes sets and marks warm-ups', async () => {
    await workoutState().startWorkout({}, { userId: USER });
    await workoutState().addExercise(selectActiveWorkout(workoutState()).id, 'bench');
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('resume-workout'));

    await fireEvent.press(await screen.findByTestId('exercise-0-add-set'));
    await fireEvent.press(screen.getByTestId('exercise-0-add-set'));
    expect(screen.getByTestId('stat-sets')).toHaveTextContent('0/3');

    await fireEvent.press(screen.getByTestId('exercise-0-set-1-warmup'));
    expect(within(screen.getByTestId('exercise-0-set-1')).getByText('W')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('exercise-0-set-3-remove'));
    expect(screen.getByTestId('stat-sets')).toHaveTextContent('0/2');
  });

  it('shows the duration input for timed exercises', async () => {
    const id = await workoutState().startWorkout({}, { userId: USER });
    await workoutState().addExercise(id, 'plank');
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('resume-workout'));
    expect(await screen.findByTestId('exercise-0-set-1-seconds')).toBeTruthy();
    expect(screen.queryByTestId('exercise-0-set-1-weight')).toBeNull();
    expect(screen.getByText('Seconds')).toBeTruthy();
  });
});

describe('when the user chose lb', () => {
  const openBench = async ({ weight_kg } = {}) => {
    const id = await workoutState().startWorkout({}, { userId: USER });
    await workoutState().addExercise(id, 'bench');
    if (weight_kg) await workoutState().updateSet(benchSet().id, { weight_kg });
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('resume-workout'));
    return screen.findByTestId('exercise-0-set-1-weight');
  };
  const benchSet = () => Object.values(workoutState().sets).find((s) => s.exercise_id === 'bench' && !s.completed_at);
  const weightInput = () => screen.getByTestId('exercise-0-set-1-weight');

  beforeEach(() => useSettingsStore.setState({ pending: { unit_system: 'lb' } }));

  it('takes the weight in lb, stores kg and shows the same lb again', async () => {
    expect((await openBench()).props.accessibilityLabel).toBe('Set 1 weight in pounds');
    expect(within(screen.getByTestId('exercise-0')).getByText('lb')).toBeTruthy(); // column heading
    await fireEvent(weightInput(), 'focus');
    await fireEvent.changeText(weightInput(), '12.5');
    expect(benchSet().weight_kg).toBe(5.67);
    await fireEvent(weightInput(), 'blur');
    expect(weightInput().props.value).toBe('12.5');
  });

  it('does not change a stored weight that was only looked at', async () => {
    expect((await openBench({ weight_kg: 60 })).props.value).toBe('132.3');
    await fireEvent(weightInput(), 'focus');
    await fireEvent(weightInput(), 'blur');
    expect(benchSet().weight_kg).toBe(60);
  });

  it('shows volume and the last-time hint in lb', async () => {
    const before = await workoutState().startWorkout({}, { userId: USER, now: T0 });
    await workoutState().addExercise(before, 'bench');
    await workoutState().updateSet(benchSet().id, { weight_kg: 61.23, reps: 8 });
    await workoutState().toggleSetComplete(benchSet().id);
    await workoutState().finishWorkout(before);

    await openBench(); // the new set starts from last time's 135 lb × 8
    expect(screen.getByText(/Last time: 135 lb × 8/)).toBeTruthy();
    expect(weightInput().props.value).toBe('135');
    await fireEvent.press(screen.getByTestId('exercise-0-set-1-done'));
    expect(screen.getByTestId('stat-volume')).toHaveTextContent('1,080 lb');
  });
});

describe('starting from a routine', () => {
  it('starts a routine day pre-filled with its target sets, and can be resumed', async () => {
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('routine-card-tpl'));
    await fireEvent.press(await screen.findByTestId('start-day'));

    await screen.findByTestId('active-workout-screen');
    expect(screen.getByText('Back Squat')).toBeTruthy();
    expect(screen.getByTestId('stat-sets')).toHaveTextContent('0/3');
    expect(screen.getByTestId('exercise-0-set-1-reps').props.value).toBe('8');
    expect(selectActiveWorkout(workoutState())).toMatchObject({ routine_id: 'tpl', name: 'Full Body' });
  });
});

describe('rest timer', () => {
  const rest = () => useRestTimerStore.getState();
  const start = async () => {
    const id = await workoutState().startWorkout({ routineId: 'tpl', dayIndex: 0 }, { userId: USER });
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('resume-workout'));
    await screen.findByTestId('active-workout-screen');
    return id;
  };

  it('starts the rest planned in the routine when a set is ticked', async () => {
    const id = await start();
    expect(screen.queryByTestId('rest-timer')).toBeNull();
    await fireEvent.press(screen.getByTestId('exercise-0-set-1-done'));
    expect(screen.getByTestId('rest-remaining')).toHaveTextContent('1:30');
    expect(rest()).toMatchObject({ workoutId: id, alertScheduled: true });
  });

  it('stops when that set is unticked, but not when an earlier one is', async () => {
    await start();
    await fireEvent.press(screen.getByTestId('exercise-0-set-1-done'));
    await fireEvent.press(screen.getByTestId('exercise-0-set-2-done'));
    await fireEvent.press(screen.getByTestId('exercise-0-set-1-done'));
    expect(screen.getByTestId('rest-timer')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('exercise-0-set-2-done'));
    expect(screen.queryByTestId('rest-timer')).toBeNull();
  });

  it('can be paused, extended and skipped', async () => {
    await start();
    await fireEvent.press(screen.getByTestId('exercise-0-set-1-done'));
    await fireEvent.press(screen.getByTestId('rest-pause'));
    expect(screen.getByText('Rest paused')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rest-add'));
    expect(getRemainingSeconds(rest().timer)).toBeGreaterThan(100);
    await fireEvent.press(screen.getByText('Resume'));
    expect(rest().timer.status).toBe('running');
    await fireEvent.press(screen.getByTestId('rest-skip'));
    expect(screen.queryByTestId('rest-timer')).toBeNull();
  });

  it('says when rest is over, even if it ended while the app was closed', async () => {
    const id = await start();
    await act(async () => {
      useRestTimerStore.setState({
        workoutId: id,
        timer: { status: 'running', totalSeconds: 90, startedAtMs: Date.now() - 120_000, endsAtMs: Date.now() - 30_000, remainingMs: 90_000 },
      });
    });
    expect(screen.getByText('Rest is over')).toBeTruthy();
    expect(screen.queryByTestId('rest-pause')).toBeNull();
  });

  it('does not show a rest left over from another workout', async () => {
    await start();
    await act(async () => rest().start({ workoutId: 'another', setId: 'x', seconds: 60 }));
    expect(screen.queryByTestId('rest-timer')).toBeNull();
  });

  it('offers alerts instead of prompting, and schedules one once allowed', async () => {
    Notifications.getPermissionsAsync.mockResolvedValue({ status: 'undetermined', canAskAgain: true });
    await start();
    await fireEvent.press(screen.getByTestId('exercise-0-set-1-done'));
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

    const offer = await screen.findByTestId('rest-allow-alerts');
    Notifications.requestPermissionsAsync.mockImplementationOnce(async () => {
      Notifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' });
      return { status: 'granted' };
    });
    await fireEvent.press(offer);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.objectContaining({ title: 'Rest is over' }) })
    );
    expect(screen.queryByTestId('rest-allow-alerts')).toBeNull();
  });
});

describe('finish and discard', () => {
  it('offers to discard when nothing has been ticked', async () => {
    const id = await workoutState().startWorkout({}, { userId: USER });
    await workoutState().addExercise(id, 'bench');
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('resume-workout'));

    await fireEvent.press(await screen.findByTestId('finish-workout'));
    expect(confirmAction).toHaveBeenCalledWith(expect.objectContaining({ title: 'Nothing logged yet' }));
    await screen.findByTestId('routine-list-screen');
    expect(workoutState().workouts[id].deleted_at).toBeTruthy();
  });

  it('keeps the workout when the user cancels discard', async () => {
    confirmAction.mockResolvedValueOnce(false);
    const id = await workoutState().startWorkout({}, { userId: USER });
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('resume-workout'));
    await fireEvent.press(await screen.findByTestId('discard-workout'));
    expect(screen.getByTestId('active-workout-screen')).toBeTruthy();
    expect(workoutState().workouts[id].deleted_at).toBeNull();
  });

  it('asks before removing an exercise that has logged sets', async () => {
    const id = await workoutState().startWorkout({}, { userId: USER });
    await workoutState().addExercise(id, 'bench');
    await workoutState().addExercise(id, 'squat');
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('resume-workout'));

    // Not logged yet: removed without asking.
    await fireEvent.press(await screen.findByTestId('exercise-1-remove'));
    expect(confirmAction).not.toHaveBeenCalled();
    expect(screen.queryByText('Back Squat')).toBeNull();

    await fireEvent.press(screen.getByTestId('exercise-0-set-1-done'));
    await fireEvent.press(screen.getByTestId('exercise-0-remove'));
    expect(confirmAction).toHaveBeenCalledWith(expect.objectContaining({ title: 'Remove exercise?' }));
    expect(await screen.findByTestId('workout-empty')).toBeTruthy();
  });
});

describe('states', () => {
  it('shows an empty state when no workout is in progress', async () => {
    await renderWorkout();
    // Deep link straight to the screen (e.g. after finishing on another device).
    await fireEvent.press(await screen.findByTestId('start-empty-workout'));
    const id = selectActiveWorkout(workoutState()).id;
    await workoutState().discardWorkout(id);
    expect(await screen.findByTestId('no-active-workout')).toBeTruthy();
  });

  it('shows an error with retry when exercise names cannot be loaded', async () => {
    const id = await workoutState().startWorkout({}, { userId: USER });
    await workoutState().addExercise(id, 'bench', { getExercise: () => exercises[0] });
    useExerciseStore.setState({ items: [], status: 'idle', error: null, lastFetchedAt: null });
    fetchExercises.mockRejectedValueOnce(new Error('Network request failed'));
    await renderWorkout();
    await fireEvent.press(await screen.findByTestId('resume-workout'));
    expect(await screen.findByText("Couldn't load exercises")).toBeTruthy();
    expect(screen.getByText(/logged sets are safe/)).toBeTruthy();
  });
});

import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { TodayCard } from '../../components/home/TodayCard';
import { WeekCard } from '../../components/home/WeekCard';
import { StatTile } from '../../components/progress/StatTile';
import { ErrorState } from '../../components/states/ErrorState';
import { LoadingState } from '../../components/states/LoadingState';
import { OfflineBanner } from '../../components/states/OfflineBanner';
import { AppText } from '../../components/ui/AppText';
import { Banner } from '../../components/ui/Banner';
import { Screen } from '../../components/ui/Screen';
import { useResponsive } from '../../hooks/useResponsive';
import { syncNow } from '../../services/sync/syncEngine';
import { useAuthStore } from '../../store/authStore';
import { useExerciseStore } from '../../store/exerciseStore';
import { useRoutineStore } from '../../store/routineStore';
import { useSetting } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { selectActiveWorkout, selectHistory, useWorkoutStore } from '../../store/workoutStore';
import { useTheme } from '../../theme/ThemeProvider';
import { formatDayMonth, formatWeekday, todayKey } from '../../utils/date';
import { plural } from '../../utils/format';
import { nextWorkout } from '../../utils/nextWorkout';
import { weekOverview } from '../../utils/progress';
import { computeStreaks } from '../../utils/streaks';

/** Opens the workout in the Workout tab, with the routine list underneath for the back button. */
const openActiveWorkout = (navigation) =>
  navigation.navigate('WorkoutTab', { screen: 'ActiveWorkout', initial: false, pop: true });

export function HomeScreen({ navigation }) {
  const theme = useTheme();
  const { columns } = useResponsive();

  const fullName = useAuthStore((s) => s.user?.user_metadata?.full_name);
  const notice = useAuthStore((s) => s.notice);
  const clearMessages = useAuthStore((s) => s.clearMessages);
  const displayName = useSetting('display_name');
  const unit = useSetting('unit_system');
  const weeklyTarget = useSetting('weekly_target');
  const workouts = useWorkoutStore((s) => s.workouts);
  const sets = useWorkoutStore((s) => s.sets);
  const routines = useRoutineStore((s) => s.routines);
  const routineExercises = useRoutineStore((s) => s.routineExercises);
  const exercises = useExerciseStore((s) => s.items);
  const exerciseStatus = useExerciseStore((s) => s.status);
  const loadExercises = useExerciseStore((s) => s.load);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const syncError = useSyncStore((s) => s.lastError);
  const isSyncing = useSyncStore((s) => s.isSyncing);

  const [now, setNow] = useState(() => new Date());
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadExercises(); // exercise names
  }, [loadExercises]);

  // Tabs stay mounted: refresh "today" on return, and drop one-time messages on leaving.
  useFocusEffect(useCallback(() => setNow(new Date()), []));
  useEffect(
    () =>
      navigation.addListener('blur', () => {
        setError(null);
        clearMessages();
      }),
    [navigation, clearMessages]
  );

  const active = useMemo(() => selectActiveWorkout({ workouts }), [workouts]);
  const history = useMemo(() => selectHistory({ workouts }), [workouts]);
  const plan = useMemo(() => nextWorkout({ routines, routineExercises }, history), [routines, routineExercises, history]);
  const week = useMemo(() => weekOverview({ workouts, sets }, { now }), [workouts, sets, now]);
  const streaks = useMemo(() => computeStreaks(history, { weeklyTarget, now }), [history, weeklyTarget, now]);
  const exerciseById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  // Nothing of the user's on this phone only means "new user" once a sync has finished.
  const hasOwnData = Boolean(active || plan || history.length > 0);
  const canPickRoutine = Boolean(syncError) && Object.keys(routines).length > 0; // starter routines are cached
  if (!hasOwnData && !lastSyncedAt && !canPickRoutine) {
    if (isSyncing || !syncError) return <LoadingState message="Loading your day…" />;
    return <ErrorState title="Couldn't load your workouts" message={syncError} onRetry={() => syncNow()} />;
  }

  const start = async () => {
    setError(null);
    setStarting(true);
    try {
      await useWorkoutStore.getState().startWorkout({ routineId: plan.routine.id, dayIndex: plan.dayIndex });
      openActiveWorkout(navigation);
    } catch {
      setError("Couldn't start the workout on this phone. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  // A timed exercise needs its library entry to start with seconds instead of reps.
  const waitingForLibrary = exerciseStatus === 'loading' && exercises.length === 0;
  const today = todayKey(now);
  const name = displayName || fullName;
  const { daily, weekly } = streaks;
  const gap = theme.spacing.md;
  const half = { width: columns > 1 ? '50%' : '100%', padding: gap / 2 };
  const tile = { flex: 1, margin: gap / 2 };

  return (
    <Screen testID="home-screen">
      <AppText variant="title" accessibilityRole="header">
        {name ? `Hi, ${name}` : 'Welcome back'}
      </AppText>
      <AppText color="textMuted" style={{ marginBottom: theme.spacing.lg }}>
        {formatWeekday(today)}, {formatDayMonth(today)}
      </AppText>
      <OfflineBanner />
      <Banner tone="success" message={notice} />
      <Banner tone="error" message={error} testID="home-error" />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 }}>
        <View style={half}>
          <TodayCard
            active={active}
            trainedToday={streaks.lastWorkoutDay === today}
            plan={plan}
            exerciseById={exerciseById}
            starting={starting || waitingForLibrary}
            onStart={start}
            onResume={() => openActiveWorkout(navigation)}
            onBrowse={() => navigation.navigate('WorkoutTab', { screen: 'RoutineList', pop: true })}
          />
        </View>
        <View style={half}>
          <WeekCard week={week} target={weekly.target} today={today} unit={unit} />
          <View style={{ flexDirection: 'row', marginHorizontal: -gap / 2, marginTop: gap / 2 }}>
            <StatTile
              label="Day streak"
              value={plural(daily.current, 'day')}
              detail={`Longest ${plural(daily.longest, 'day')}`}
              style={tile}
              testID="home-day-streak"
            />
            <StatTile
              label="Week streak"
              value={plural(weekly.currentWeeks, 'week')}
              detail={`Goal ${plural(weekly.target, 'day')}`}
              style={tile}
              testID="home-week-streak"
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}

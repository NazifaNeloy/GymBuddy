import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { OneRepMaxChart } from '../../components/charts/OneRepMaxChart';
import { VolumeChart } from '../../components/charts/VolumeChart';
import { BodyStatsLink } from '../../components/progress/BodyStatsLink';
import { RecordCard } from '../../components/progress/RecordCard';
import { StatTile } from '../../components/progress/StatTile';
import { EmptyState } from '../../components/states/EmptyState';
import { ErrorState } from '../../components/states/ErrorState';
import { LoadingState } from '../../components/states/LoadingState';
import { OfflineBanner } from '../../components/states/OfflineBanner';
import { SyncStatus } from '../../components/states/SyncStatus';
import { AppText } from '../../components/ui/AppText';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Screen } from '../../components/ui/Screen';
import { useResponsive } from '../../hooks/useResponsive';
import { syncNow } from '../../services/sync/syncEngine';
import { useExerciseStore } from '../../store/exerciseStore';
import { useSetting } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { selectHistory, useWorkoutStore } from '../../store/workoutStore';
import { useTheme } from '../../theme/ThemeProvider';
import { plural } from '../../utils/format';
import { e1rmByExercise, recordsByExercise, weeklyVolume } from '../../utils/progress';
import { computeStreaks } from '../../utils/streaks';

const MAX_EXERCISE_CHIPS = 8;
const RECORDS_PREVIEW = 6;

function Section({ title, children }) {
  const theme = useTheme();
  return (
    <View style={{ marginTop: theme.spacing.xl }}>
      <AppText variant="heading" accessibilityRole="header" style={{ marginBottom: theme.spacing.sm }}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

export function ProgressScreen({ navigation }) {
  const theme = useTheme();
  const { columns, isTablet } = useResponsive();

  const workouts = useWorkoutStore((s) => s.workouts);
  const sets = useWorkoutStore((s) => s.sets);
  const personalRecords = useWorkoutStore((s) => s.personalRecords);
  const exercises = useExerciseStore((s) => s.items);
  const loadExercises = useExerciseStore((s) => s.load);
  const unit = useSetting('unit_system');
  const weeklyTarget = useSetting('weekly_target');
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const syncError = useSyncStore((s) => s.lastError);

  const [now, setNow] = useState(() => new Date());
  const [pickedExercise, setPickedExercise] = useState(null);
  const [showAllRecords, setShowAllRecords] = useState(false);

  useEffect(() => {
    loadExercises(); // exercise names
  }, [loadExercises]);

  // Tabs stay mounted, so refresh "today" whenever the user comes back to this one.
  useFocusEffect(useCallback(() => setNow(new Date()), []));

  const history = useMemo(() => selectHistory({ workouts }), [workouts]);
  const streaks = useMemo(() => computeStreaks(history, { weeklyTarget, now }), [history, weeklyTarget, now]);
  const volume = useMemo(() => weeklyVolume({ workouts, sets }, { now }), [workouts, sets, now]);
  const strength = useMemo(() => e1rmByExercise({ workouts, sets }), [workouts, sets]);
  const records = useMemo(() => recordsByExercise(personalRecords), [personalRecords]);
  const names = useMemo(() => new Map(exercises.map((e) => [e.id, e.name])), [exercises]);
  const nameOf = (id) => names.get(id) ?? 'Exercise';

  const openBodyStats = () => navigation.navigate('BodyStats');

  if (history.length === 0) {
    // Nothing on this phone: that only means "no workouts" once a sync has finished.
    if (!lastSyncedAt && !syncError) return <LoadingState message="Loading your progress…" />;
    // Body stats stay reachable: they work offline and without any workouts.
    return (
      <Screen testID="progress-no-workouts">
        <BodyStatsLink onPress={openBodyStats} />
        {lastSyncedAt ? (
          <EmptyState
            title="No workouts yet"
            message="Finish your first workout and your streak, volume, strength and personal records show up here."
            actionLabel="Start a workout"
            onAction={() => navigation.navigate('WorkoutTab')}
          />
        ) : (
          <ErrorState title="Couldn't load your progress" message={syncError} onRetry={() => syncNow()} />
        )}
      </Screen>
    );
  }

  const { daily, weekly, totalCompletedWorkouts } = streaks;
  const choices = strength.slice(0, MAX_EXERCISE_CHIPS);
  const exercise = choices.find((e) => e.exerciseId === pickedExercise) ?? choices[0];
  const shownRecords = showAllRecords ? records : records.slice(0, RECORDS_PREVIEW);
  const gap = theme.spacing.md;
  const tile = { flexGrow: 1, flexBasis: isTablet ? '30%' : '45%', margin: gap / 2 };

  return (
    <Screen testID="progress-screen">
      <OfflineBanner />
      <SyncStatus style={{ marginBottom: theme.spacing.md }} />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 }}>
        <StatTile
          label="Day streak"
          value={plural(daily.current, 'day')}
          detail={`Longest ${plural(daily.longest, 'day')}`}
          style={tile}
          testID="stat-day-streak"
        />
        <StatTile
          label="Week streak"
          value={plural(weekly.currentWeeks, 'week')}
          detail={`This week ${weekly.thisWeekCount}, goal ${weekly.target}`}
          style={tile}
          testID="stat-week-streak"
        />
        <StatTile
          label="Workouts"
          value={String(totalCompletedWorkouts)}
          detail="Finished in total"
          style={tile}
          testID="stat-workouts"
        />
      </View>

      <BodyStatsLink onPress={openBodyStats} style={{ marginTop: theme.spacing.xl }} />

      <View style={{ marginTop: theme.spacing.xl }}>
        <VolumeChart data={volume} unit={unit} />
      </View>

      <Section title="Strength">
        {exercise ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {choices.map((e) => (
                <Chip
                  key={e.exerciseId}
                  label={nameOf(e.exerciseId)}
                  selected={e.exerciseId === exercise.exerciseId}
                  onPress={() => setPickedExercise(e.exerciseId)}
                  testID={`strength-${e.exerciseId}`}
                />
              ))}
            </View>
            <OneRepMaxChart
              key={exercise.exerciseId}
              title={`${nameOf(exercise.exerciseId)}: estimated 1RM`}
              points={exercise.points}
              unit={unit}
            />
          </>
        ) : (
          <Card testID="strength-empty">
            <AppText color="textMuted">
              Log a set with weight and 1–12 reps to see your estimated one-rep max.
            </AppText>
          </Card>
        )}
      </Section>

      <Section title="Personal records">
        {records.length === 0 ? (
          <Card testID="records-empty">
            <AppText color="textMuted">Complete a set in a workout to set your first record.</AppText>
          </Card>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 }}>
              {shownRecords.map((r) => (
                <View key={r.exerciseId} style={{ width: `${100 / columns}%`, padding: gap / 2 }}>
                  <RecordCard
                    name={nameOf(r.exerciseId)}
                    achievedAt={r.achievedAt}
                    records={r.records}
                    unit={unit}
                    testID={`record-${r.exerciseId}`}
                  />
                </View>
              ))}
            </View>
            {records.length > RECORDS_PREVIEW ? (
              <Button
                title={showAllRecords ? 'Show fewer' : `Show all ${records.length} exercises`}
                variant="ghost"
                onPress={() => setShowAllRecords((v) => !v)}
                testID="records-toggle"
                style={{ marginTop: theme.spacing.md }}
              />
            ) : null}
          </>
        )}
      </Section>
    </Screen>
  );
}

import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { StatTile } from '../../components/progress/StatTile';
import { EmptyState } from '../../components/states/EmptyState';
import { SyncStatus } from '../../components/states/SyncStatus';
import { AppText } from '../../components/ui/AppText';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Screen } from '../../components/ui/Screen';
import { useResponsive } from '../../hooks/useResponsive';
import { useExerciseStore } from '../../store/exerciseStore';
import { useSetting } from '../../store/settingsStore';
import { selectWorkoutExercises, summarizeWorkout, useWorkoutStore } from '../../store/workoutStore';
import { useTheme } from '../../theme/ThemeProvider';
import { formatDayMonth, formatWeekday } from '../../utils/date';
import { formatElapsed } from '../../utils/format';
import { RECORD_ORDER, describeRecord, describeSet, recordLabel } from '../../utils/setText';
import { computeWeeklyStreak } from '../../utils/streaks';
import { formatVolume } from '../../utils/units';

/**
 * Split what finishWorkout reported into beaten records per exercise, and exercises done for the
 * first time. Everything is a "record" the first time, so those get one line instead of four.
 */
function groupRecords(newRecords) {
  const byExercise = new Map();
  for (const entry of newRecords) {
    const id = entry.record.exercise_id;
    byExercise.set(id, [...(byExercise.get(id) ?? []), entry]);
  }
  const beaten = [];
  const firstTimes = [];
  for (const [exerciseId, entries] of byExercise) {
    if (entries.every((e) => e.previousValue === null)) firstTimes.push(exerciseId);
    else
      beaten.push({
        exerciseId,
        entries: entries.sort(
          (a, b) => RECORD_ORDER.indexOf(a.record.record_type) - RECORD_ORDER.indexOf(b.record.record_type)
        ),
      });
  }
  return { beaten, firstTimes };
}

function RecordLine({ entry, unit }) {
  const theme = useTheme();
  const { record, previousValue } = entry;
  const type = record.record_type;
  const value = describeRecord(type, record.value, unit, record.reps);
  const before = previousValue === null ? '' : `was ${describeRecord(type, previousValue, unit)}`;
  return (
    <View
      accessible
      accessibilityLabel={[recordLabel(type), value, before].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingVertical: theme.spacing.xxs }}
    >
      <AppText variant="caption" color="textMuted">
        {recordLabel(type)}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <AppText variant="label">{value}</AppText>
        {before ? (
          <AppText variant="caption" color="textMuted" style={{ marginLeft: theme.spacing.sm }}>
            {before}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

/** Shown after finishing a workout: totals, records broken and every set done. */
export function WorkoutSummaryScreen({ navigation, route }) {
  const theme = useTheme();
  const { columns, isTablet } = useResponsive();
  const { workoutId, newRecords } = route.params ?? {};

  const workouts = useWorkoutStore((s) => s.workouts);
  const sets = useWorkoutStore((s) => s.sets);
  const exercises = useExerciseStore((s) => s.items);
  const loadExercises = useExerciseStore((s) => s.load);
  const unit = useSetting('unit_system');
  const weeklyTarget = useSetting('weekly_target');

  useEffect(() => {
    loadExercises(); // exercise names
  }, [loadExercises]);

  const exerciseById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const { beaten, firstTimes } = groupRecords(newRecords ?? []);
  const workout = workouts[workoutId];

  const close = (tab) => {
    navigation.popToTop(); // the Workout tab goes back to the routines
    navigation.navigate(tab);
  };

  if (!workout || workout.deleted_at || !workout.ended_at) {
    return (
      <EmptyState
        testID="summary-not-found"
        title="Nothing to show here"
        message="This workout isn't finished, or it was deleted."
        actionLabel="Back to routines"
        onAction={() => navigation.popToTop()}
      />
    );
  }

  const summary = summarizeWorkout({ workouts, sets }, workoutId);
  const groups = selectWorkoutExercises({ sets }, workoutId);
  const week = computeWeeklyStreak(workouts, weeklyTarget, { now: new Date(workout.ended_at) });
  const nameOf = (id) => exerciseById.get(id)?.name ?? 'Exercise';
  const gap = theme.spacing.md;
  const tile = { flexGrow: 1, flexBasis: isTablet ? '22%' : '45%', margin: gap / 2 };
  const cell = { width: `${100 / Math.min(columns, 2)}%`, padding: gap / 2 };
  const heading = { marginTop: theme.spacing.xl, marginBottom: theme.spacing.sm };

  return (
    <Screen testID="workout-summary-screen">
      <AppText variant="title" accessibilityRole="header">
        Workout complete
      </AppText>
      <AppText color="textMuted">
        {workout.name} · {formatWeekday(workout.ended_at)}, {formatDayMonth(workout.ended_at)}
      </AppText>
      <AppText
        variant="label"
        color={week.thisWeekCount >= week.target ? 'success' : 'primary'}
        style={{ marginTop: theme.spacing.xs }}
        testID="summary-week"
      >
        {week.thisWeekCount >= week.target
          ? '✓ You reached your weekly goal!'
          : `${week.thisWeekCount} of ${week.target} days done this week`}
      </AppText>
      <SyncStatus style={{ marginTop: theme.spacing.xs, marginBottom: theme.spacing.lg }} />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 }}>
        <StatTile label="Time" value={formatElapsed(summary.durationSeconds)} style={tile} testID="summary-time" />
        <StatTile label="Exercises" value={String(summary.exerciseCount)} style={tile} testID="summary-exercises" />
        <StatTile label="Sets" value={String(summary.setCount)} style={tile} testID="summary-sets" />
        <StatTile label="Volume" value={formatVolume(summary.volumeKg, unit)} style={tile} testID="summary-volume" />
      </View>

      {beaten.length > 0 ? (
        <>
          <AppText variant="heading" accessibilityRole="header" style={heading}>
            New personal records
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 }}>
            {beaten.map(({ exerciseId, entries }) => (
              <View key={exerciseId} style={cell}>
                <Card style={{ borderColor: theme.colors.success }} testID={`new-records-${exerciseId}`}>
                  <AppText variant="label" style={{ marginBottom: theme.spacing.xs }}>
                    {nameOf(exerciseId)}
                  </AppText>
                  {entries.map((entry) => (
                    <RecordLine key={entry.record.record_type} entry={entry} unit={unit} />
                  ))}
                </Card>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {firstTimes.length > 0 ? (
        <Card style={{ marginTop: theme.spacing.xl }} testID="first-times">
          <AppText variant="heading">First time logged</AppText>
          <AppText style={{ marginTop: theme.spacing.xs }}>{firstTimes.map(nameOf).join(', ')}</AppText>
          <AppText variant="caption" color="textMuted" style={{ marginTop: theme.spacing.xs }}>
            Today’s numbers are your records to beat.
          </AppText>
        </Card>
      ) : null}

      <AppText variant="heading" accessibilityRole="header" style={heading}>
        What you did
      </AppText>
      <Card testID="summary-sets-list">
        {groups.map((g, i) => {
          const tracking = exerciseById.get(g.exerciseId)?.tracking;
          return (
            <View key={g.exerciseOrder} style={{ marginTop: i === 0 ? 0 : theme.spacing.md }}>
              <AppText variant="label">{nameOf(g.exerciseId)}</AppText>
              <AppText color="textMuted">
                {g.sets
                  .map((s) => `${describeSet(s, tracking, unit)}${s.is_warmup ? ' (warm-up)' : ''}`)
                  .join(' · ')}
              </AppText>
            </View>
          );
        })}
      </Card>

      <Button title="Done" onPress={() => close('HomeTab')} style={{ marginTop: theme.spacing.xl }} testID="summary-done" />
      <Button title="See your progress" variant="ghost" onPress={() => close('ProgressTab')} testID="summary-progress" />
    </Screen>
  );
}

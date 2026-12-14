import { View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { plural } from '../../utils/format';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

const PREVIEW = 4;

/** '3 × 8–12', or '3 × 30 sec' for timed exercises. */
function targetLabel(item, exercise) {
  const { target_sets: sets, target_reps_min: min, target_reps_max: max } = item;
  const range = min === max || !max ? `${min}` : `${min}–${max}`;
  return `${sets} × ${range}${exercise?.tracking === 'duration' ? ' sec' : ''}`;
}

function PlanPreview({ items, exerciseById }) {
  const theme = useTheme();
  const shown = items.length > PREVIEW + 1 ? items.slice(0, PREVIEW) : items; // never "+1 more"
  return (
    <View style={{ marginTop: theme.spacing.md }}>
      {shown.map((item) => {
        const exercise = exerciseById.get(item.exercise_id);
        return (
          <View key={item.id} style={{ flexDirection: 'row', paddingVertical: theme.spacing.xxs }}>
            <AppText style={{ flex: 1, marginRight: theme.spacing.sm }} numberOfLines={1}>
              {exercise?.name ?? 'Exercise'}
            </AppText>
            <AppText color="textMuted">{targetLabel(item, exercise)}</AppText>
          </View>
        );
      })}
      {items.length > shown.length ? (
        <AppText variant="caption" color="textMuted" style={{ marginTop: theme.spacing.xs }}>
          +{items.length - shown.length} more
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * The main thing to do now: resume the workout in progress, start the next planned one, or pick a
 * first routine. After training today it says so and offers the next workout more quietly.
 */
export function TodayCard({ active, trainedToday, plan, exerciseById, starting, onStart, onResume, onBrowse, style }) {
  const theme = useTheme();
  const buttonStyle = { marginTop: theme.spacing.lg };

  if (active) {
    return (
      <Card style={[{ borderColor: theme.colors.primary, borderWidth: 2 }, style]} testID="today-active">
        <AppText variant="caption" color="primary">
          Workout in progress
        </AppText>
        <AppText variant="title">{active.name}</AppText>
        <Button title="Resume workout" onPress={onResume} style={buttonStyle} testID="resume-workout" />
      </Card>
    );
  }

  const done = trainedToday ? (
    <AppText variant="label" color="success" testID="trained-today" style={{ marginBottom: theme.spacing.xs }}>
      ✓ You trained today. Nice work!
    </AppText>
  ) : null;

  if (!plan) {
    return (
      <Card style={style} testID="today-no-plan">
        {done}
        <AppText variant="title">Choose a routine</AppText>
        <AppText color="textMuted" style={{ marginTop: theme.spacing.xs }}>
          Start from a beginner plan or build your own. Your next workout will then be waiting here.
        </AppText>
        <Button title="See routines" onPress={onBrowse} style={buttonStyle} testID="browse-routines" />
      </Card>
    );
  }

  const { routine, dayName, items } = plan;
  const oneDay = routine.days.length === 1;
  const size = plural(items.length, 'exercise');
  return (
    <Card style={style} testID="today-plan">
      {done}
      <AppText variant="caption" color="textMuted">
        {trainedToday ? 'Next workout' : "Today's workout"}
      </AppText>
      <AppText variant="title">{oneDay ? routine.name : dayName}</AppText>
      <AppText color="textMuted">{oneDay ? size : `${routine.name} · ${size}`}</AppText>
      <PlanPreview items={items} exerciseById={exerciseById} />
      <Button
        title="Start workout"
        variant={trainedToday ? 'secondary' : 'primary'}
        onPress={onStart}
        loading={starting}
        style={buttonStyle}
        testID="start-planned-workout"
      />
      <Button title="Choose another" variant="ghost" onPress={onBrowse} testID="browse-routines" />
    </Card>
  );
}

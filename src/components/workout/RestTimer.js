import { useEffect, useState } from 'react';
import { Vibration, View } from 'react-native';
import { useNow } from '../../hooks/useNow';
import { ensurePermission } from '../../services/notifications';
import { useRestTimerStore } from '../../store/restTimerStore';
import { useTheme } from '../../theme/ThemeProvider';
import { formatSeconds, plural } from '../../utils/format';
import { getRemainingMs, getRemainingSeconds, syncRestTimer } from '../../utils/restTimer';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';

const JUST_ENDED_MS = 1500;

function Countdown({ timer }) {
  const theme = useTheme();
  const { colors, radius, spacing } = theme;
  const { pause, resume, add, clear, refreshAlert } = useRestTimerStore.getState();
  const alertScheduled = useRestTimerStore((s) => s.alertScheduled);
  const now = useNow(250);
  const [canAskForAlerts, setCanAskForAlerts] = useState(false);

  useEffect(() => {
    let mounted = true;
    ensurePermission()
      .then((status) => mounted && setCanAskForAlerts(status === 'undetermined'))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const current = syncRestTimer(timer, now);
  const finished = current.status === 'finished';
  const paused = current.status === 'paused';
  // `now` can be a moment older than a timer that just started, so cap at the full rest.
  const seconds = Math.min(getRemainingSeconds(current, now), current.totalSeconds);
  const fraction = current.totalSeconds ? Math.min(1, getRemainingMs(current, now) / (current.totalSeconds * 1000)) : 0;

  // The notification already sounds when rest ends; without one, buzz if the user is here to feel it.
  useEffect(() => {
    if (finished && !alertScheduled && Date.now() - timer.endsAtMs < JUST_ENDED_MS) Vibration.vibrate(400);
  }, [finished, alertScheduled, timer.endsAtMs]);

  const allowAlerts = async () => {
    setCanAskForAlerts(false);
    const status = await ensurePermission({ ask: true }).catch(() => 'denied');
    if (status === 'granted') refreshAlert();
  };

  const compact = { paddingHorizontal: spacing.sm, marginLeft: spacing.xs };
  return (
    <View
      testID="rest-timer"
      style={{
        backgroundColor: finished ? colors.successSoft : colors.primarySoft,
        borderRadius: radius.lg,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        marginBottom: spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color={finished ? 'success' : 'textMuted'} accessibilityLiveRegion="polite">
            {finished ? 'Rest is over' : paused ? 'Rest paused' : 'Rest'}
          </AppText>
          {finished ? (
            <AppText variant="label">Next set!</AppText>
          ) : (
            <AppText
              variant="title"
              accessibilityRole="timer"
              accessibilityLabel={`${plural(seconds, 'second')} of rest left`}
              testID="rest-remaining"
            >
              {formatSeconds(seconds)}
            </AppText>
          )}
        </View>
        <Button
          title="+15 s"
          accessibilityHint="Adds 15 seconds of rest"
          variant="ghost"
          onPress={() => add(15)}
          style={compact}
          testID="rest-add"
        />
        {finished ? null : (
          <Button
            title={paused ? 'Resume' : 'Pause'}
            accessibilityHint="Rest timer"
            variant="ghost"
            onPress={paused ? resume : pause}
            style={compact}
            testID="rest-pause"
          />
        )}
        <Button
          title={finished ? 'Close' : 'Skip'}
          accessibilityHint={finished ? 'Closes the rest timer' : 'Ends the rest now'}
          variant="ghost"
          onPress={clear}
          style={compact}
          testID="rest-skip"
        />
      </View>
      {finished ? null : (
        <View style={{ height: 4, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' }}>
          <View style={{ width: `${fraction * 100}%`, height: 4, backgroundColor: colors.primary }} />
        </View>
      )}
      {canAskForAlerts ? (
        <Button title="Alert me when rest ends" variant="ghost" onPress={allowAlerts} testID="rest-allow-alerts" />
      ) : null}
    </View>
  );
}

/** Rest countdown for this workout; renders nothing while not resting. */
export function RestTimer({ workoutId }) {
  const timer = useRestTimerStore((s) => s.timer);
  const owner = useRestTimerStore((s) => s.workoutId);
  if (timer.status === 'idle' || owner !== workoutId) return null;
  return <Countdown timer={timer} />;
}

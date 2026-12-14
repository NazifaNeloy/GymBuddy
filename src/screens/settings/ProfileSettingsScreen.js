import { useState } from 'react';
import { View } from 'react-native';
import { SignOutButton } from '../../components/settings/SignOutButton';
import { EmptyState } from '../../components/states/EmptyState';
import { ErrorState } from '../../components/states/ErrorState';
import { LoadingState } from '../../components/states/LoadingState';
import { SyncStatus } from '../../components/states/SyncStatus';
import { AppText } from '../../components/ui/AppText';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Screen } from '../../components/ui/Screen';
import { Stepper } from '../../components/ui/Stepper';
import { TextField } from '../../components/ui/TextField';
import { EXPERIENCE_OPTIONS, GOAL_OPTIONS, UNIT_OPTIONS } from '../../constants/training';
import { ensurePermission } from '../../services/notifications';
import { syncNow } from '../../services/sync/syncEngine';
import { useAuthStore } from '../../store/authStore';
import { DISPLAY_NAME_MAX, useSetting, useSettingsStore } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { useTheme } from '../../theme/ThemeProvider';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** 'HH:MM:SS' from Postgres -> 'HH:MM' for editing. */
const toHourMinute = (time) => (time ? time.slice(0, 5) : '');

function Section({ title, children, testID }) {
  const theme = useTheme();
  return (
    <Card testID={testID} style={{ marginBottom: theme.spacing.lg }}>
      <AppText variant="heading" accessibilityRole="header" style={{ marginBottom: theme.spacing.md }}>
        {title}
      </AppText>
      {children}
    </Card>
  );
}

function ChoiceRow({ options, value, onSelect, testIDPrefix }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          selected={value === option.value}
          onPress={() => onSelect(option.value)}
          testID={`${testIDPrefix}-${option.value}`}
        />
      ))}
    </View>
  );
}

export function ProfileSettingsScreen() {
  const theme = useTheme();

  const profile = useSettingsStore((s) => s.profile);
  const pending = useSettingsStore((s) => s.pending);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const displayName = useSetting('display_name');
  const themePreference = useSetting('theme');
  const unitSystem = useSetting('unit_system');
  const weeklyTarget = useSetting('weekly_target');
  const goal = useSetting('goal');
  const experienceLevel = useSetting('experience_level');
  const remindersOn = useSetting('reminders_enabled');
  const reminderTime = useSetting('reminder_time');

  const email = useAuthStore((s) => s.user?.email);
  const authError = useAuthStore((s) => s.error);

  const isSyncing = useSyncStore((s) => s.isSyncing);
  const syncError = useSyncStore((s) => s.lastError);

  // Text drafts follow the saved value when it changes (e.g. a pull from another device).
  const [nameDraft, setNameDraft] = useState(displayName ?? '');
  const [syncedName, setSyncedName] = useState(displayName);
  const [timeDraft, setTimeDraft] = useState(toHourMinute(reminderTime));
  const [syncedTime, setSyncedTime] = useState(reminderTime);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null); // { tone, message }

  if (displayName !== syncedName) {
    setSyncedName(displayName);
    setNameDraft(displayName ?? '');
  }
  if (reminderTime !== syncedTime) {
    setSyncedTime(reminderTime);
    setTimeDraft(toHourMinute(reminderTime));
  }

  // Hooks above; early states below.
  const hasSettings = profile !== null || Object.keys(pending).length > 0;
  if (!hasSettings && isSyncing) return <LoadingState message="Loading your settings…" />;
  if (!hasSettings) {
    // This is the only place to sign out, so the button stays even when settings can't load.
    return (
      <Screen width="form" testID="profile-no-settings">
        {syncError ? (
          <ErrorState title="Couldn't load your settings" message={syncError} onRetry={() => syncNow()} />
        ) : (
          <EmptyState
            title="Settings aren't on this phone yet"
            message="They download when you're online. Your changes are saved here as soon as you make them."
            actionLabel="Sync now"
            onAction={() => syncNow()}
          />
        )}
        <Banner tone="error" message={authError} testID="auth-error" />
        <SignOutButton />
      </Screen>
    );
  }

  /** Save a patch. Offline-first: the change applies at once and is queued for sync. */
  async function save(patch) {
    setNotice(null);
    try {
      const result = await updateSettings(patch);
      setErrors(result.ok ? {} : result.errors);
      return result.ok;
    } catch {
      setNotice({ tone: 'error', message: "Couldn't save that change. Please try again." });
      return false;
    }
  }

  function saveName() {
    const trimmed = nameDraft.trim();
    if ((trimmed || null) === (displayName ?? null)) return;
    save({ display_name: nameDraft });
  }

  function saveTime() {
    if (timeDraft.trim() === toHourMinute(reminderTime)) return;
    save({ reminder_time: timeDraft.trim() });
  }

  async function toggleReminders(next) {
    setNotice(null);
    // Ask for notification permission only when the user turns reminders on.
    if (next && (await ensurePermission({ ask: true })) === 'denied') {
      setNotice({
        tone: 'warning',
        message: 'Notifications are off for GymBuddy. Turn them on in your phone settings to get reminders.',
      });
      return;
    }
    save({ reminders_enabled: next });
  }

  return (
    <Screen testID="profile-settings-screen">
      <AppText variant="title" accessibilityRole="header">
        Profile
      </AppText>
      <SyncStatus style={{ marginTop: theme.spacing.xs, marginBottom: theme.spacing.lg }} />
      <Banner tone={notice?.tone} message={notice?.message} testID="settings-notice" />
      <Banner tone="error" message={authError} testID="auth-error" />

      <Section title="Account" testID="account-section">
        <AppText variant="caption" color="textMuted">
          Signed in as
        </AppText>
        <AppText style={{ marginBottom: theme.spacing.lg }} testID="account-email">
          {email ?? 'Unknown'}
        </AppText>
        <TextField
          label="Display name"
          hint={`Saves when you leave the field. Up to ${DISPLAY_NAME_MAX} characters.`}
          value={nameDraft}
          onChangeText={setNameDraft}
          error={errors.display_name}
          maxLength={DISPLAY_NAME_MAX}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={saveName}
          onBlur={saveName}
          testID="display-name-input"
        />
        <SignOutButton />
      </Section>

      <Section title="Appearance" testID="appearance-section">
        <AppText variant="label" style={{ marginBottom: theme.spacing.sm }}>
          Theme
        </AppText>
        <ChoiceRow
          options={THEME_OPTIONS}
          value={themePreference}
          onSelect={(v) => save({ theme: v })}
          testIDPrefix="theme"
        />
        <AppText variant="label" style={{ marginTop: theme.spacing.md, marginBottom: theme.spacing.sm }}>
          Weight units
        </AppText>
        <ChoiceRow
          options={UNIT_OPTIONS}
          value={unitSystem}
          onSelect={(v) => save({ unit_system: v })}
          testIDPrefix="units"
        />
      </Section>

      <Section title="Training" testID="training-section">
        <Stepper
          label="Workouts per week"
          value={weeklyTarget}
          min={1}
          max={7}
          onChange={(v) => save({ weekly_target: v })}
          testID="weekly-target"
        />
        <AppText variant="label" style={{ marginTop: theme.spacing.md, marginBottom: theme.spacing.sm }}>
          Main goal
        </AppText>
        <ChoiceRow options={GOAL_OPTIONS} value={goal} onSelect={(v) => save({ goal: v })} testIDPrefix="goal" />
        <AppText variant="label" style={{ marginTop: theme.spacing.md, marginBottom: theme.spacing.sm }}>
          Experience
        </AppText>
        <ChoiceRow
          options={EXPERIENCE_OPTIONS}
          value={experienceLevel}
          onSelect={(v) => save({ experience_level: v })}
          testIDPrefix="experience"
        />
      </Section>

      <Section title="Reminders" testID="reminders-section">
        <AppText variant="body" style={{ marginBottom: theme.spacing.md }}>
          {remindersOn ? 'A daily reminder is on.' : 'Get a daily nudge to train.'}
        </AppText>
        <Button
          title={remindersOn ? 'Turn reminders off' : 'Turn reminders on'}
          variant="secondary"
          onPress={() => toggleReminders(!remindersOn)}
          testID="reminders-toggle"
          style={{ marginBottom: theme.spacing.lg }}
        />
        {remindersOn ? (
          <TextField
            label="Reminder time"
            hint="24-hour time, for example 18:30"
            value={timeDraft}
            onChangeText={setTimeDraft}
            error={errors.reminder_time}
            keyboardType="numbers-and-punctuation"
            returnKeyType="done"
            onSubmitEditing={saveTime}
            onBlur={saveTime}
            testID="reminder-time-input"
          />
        ) : null}
      </Section>
    </Screen>
  );
}

import { useEffect, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { OptionList } from '../../components/onboarding/OptionList';
import { StepProgress } from '../../components/onboarding/StepProgress';
import { AppText } from '../../components/ui/AppText';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { Stepper } from '../../components/ui/Stepper';
import { EXPERIENCE_OPTIONS, GOAL_OPTIONS, UNIT_OPTIONS } from '../../constants/training';
import { useSetting, useSettingsStore } from '../../store/settingsStore';
import { useTheme } from '../../theme/ThemeProvider';

const FEATURES = [
  ['Follow a plan', 'Start from a beginner routine or build your own.'],
  ['Log every set', 'It works without internet and syncs later.'],
  ['See your progress', 'Streaks, personal records and charts.'],
];

const TARGET_HINTS = {
  beginner: '2 or 3 days a week is a great start. Rest days help you recover.',
  intermediate: '3 to 5 days a week suits most people with some experience.',
  advanced: 'Pick what you can keep up every week.',
};

const LAST_STEP = 3;

function Title({ children, subtitle }) {
  const theme = useTheme();
  return (
    <View style={{ marginBottom: theme.spacing.xl }}>
      <AppText variant="title" accessibilityRole="header">
        {children}
      </AppText>
      <AppText color="textMuted" style={{ marginTop: theme.spacing.xs }}>
        {subtitle}
      </AppText>
    </View>
  );
}

function Welcome() {
  const theme = useTheme();
  return (
    <>
      <AppText variant="label" color="primary" style={{ marginBottom: theme.spacing.sm }}>
        GymBuddy
      </AppText>
      <AppText variant="display" accessibilityRole="header">
        Welcome! Let’s get you started
      </AppText>
      <View style={{ marginVertical: theme.spacing.xl }}>
        {FEATURES.map(([title, text]) => (
          <View key={title} style={{ marginBottom: theme.spacing.lg }}>
            <AppText variant="heading">{title}</AppText>
            <AppText color="textMuted">{text}</AppText>
          </View>
        ))}
      </View>
    </>
  );
}

/**
 * Shown once after the first sign-in: a short welcome, then goal, experience, and units with the
 * weekly target. Answers start from the saved settings, so skipping changes nothing but the
 * "done" flag. RootNavigator switches to the app as soon as onboarding is marked complete.
 */
export function OnboardingScreen() {
  const theme = useTheme();
  const savedGoal = useSetting('goal');
  const savedExperience = useSetting('experience_level');
  const savedUnit = useSetting('unit_system');
  const savedTarget = useSetting('weekly_target');

  const [step, setStep] = useState(0); // 0 = welcome
  const [goal, setGoal] = useState(savedGoal);
  const [experienceLevel, setExperienceLevel] = useState(savedExperience);
  const [unitSystem, setUnitSystem] = useState(savedUnit);
  const [weeklyTarget, setWeeklyTarget] = useState(savedTarget);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Android's back button goes to the previous step instead of closing the app.
  useEffect(() => {
    if (Platform.OS !== 'android' || step === 0) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep((s) => s - 1);
      return true;
    });
    return () => sub.remove();
  }, [step]);

  async function finish() {
    setError(null);
    setSaving(true);
    try {
      const result = await useSettingsStore
        .getState()
        .completeOnboarding({ goal, experienceLevel, unitSystem, weeklyTarget });
      if (!result.ok) throw new Error('invalid answers');
    } catch {
      setError("Couldn't save your answers on this phone. Please try again.");
      setSaving(false);
    }
  }

  const isLast = step === LAST_STEP;
  return (
    <Screen key={step} width="form" testID={`onboarding-step-${step}`}>
      {step > 0 ? <StepProgress step={step} total={LAST_STEP} /> : null}

      {step === 0 ? <Welcome /> : null}

      {step === 1 ? (
        <>
          <Title subtitle="Pick the one that matters most to you right now.">What’s your main goal?</Title>
          <OptionList label="Main goal" options={GOAL_OPTIONS} value={goal} onSelect={setGoal} testIDPrefix="goal" />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Title subtitle="There’s no wrong answer.">How much gym experience do you have?</Title>
          <OptionList
            label="Gym experience"
            options={EXPERIENCE_OPTIONS}
            value={experienceLevel}
            onSelect={setExperienceLevel}
            testIDPrefix="experience"
          />
        </>
      ) : null}

      {isLast ? (
        <>
          <Title subtitle="You can change all of this later in Profile.">Set up your training</Title>
          <AppText variant="heading" style={{ marginBottom: theme.spacing.sm }}>
            Weight units
          </AppText>
          <OptionList
            label="Weight units"
            options={UNIT_OPTIONS}
            value={unitSystem}
            onSelect={setUnitSystem}
            testIDPrefix="units"
            style={{ marginBottom: theme.spacing.lg }}
          />
          <AppText variant="heading" style={{ marginBottom: theme.spacing.xs }}>
            Weekly goal
          </AppText>
          <AppText color="textMuted" style={{ marginBottom: theme.spacing.md }}>
            {TARGET_HINTS[experienceLevel]}
          </AppText>
          <Stepper
            label="Workouts per week"
            value={weeklyTarget}
            min={1}
            max={7}
            onChange={setWeeklyTarget}
            testID="weekly-target"
            style={{ marginBottom: theme.spacing.xl }}
          />
        </>
      ) : null}

      <Banner tone="error" message={error} testID="onboarding-error" />
      <Button
        title={step === 0 ? 'Get started' : isLast ? 'Finish' : 'Continue'}
        onPress={isLast ? finish : () => setStep(step + 1)}
        disabled={step === 1 && !goal}
        loading={saving}
        testID="onboarding-next"
      />
      <View style={{ flexDirection: 'row', justifyContent: step > 0 ? 'space-between' : 'center', marginTop: theme.spacing.sm }}>
        {step > 0 ? (
          <Button title="Back" variant="ghost" onPress={() => setStep(step - 1)} disabled={saving} testID="onboarding-back" />
        ) : null}
        {!isLast ? (
          <Button title="Skip for now" variant="ghost" onPress={finish} disabled={saving} testID="onboarding-skip" />
        ) : null}
      </View>
    </Screen>
  );
}

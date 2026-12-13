import { useState } from 'react';
import { View } from 'react-native';
import { PhotoField } from '../../components/bodyStats/PhotoField';
import { EmptyState } from '../../components/states/EmptyState';
import { AppText } from '../../components/ui/AppText';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Screen } from '../../components/ui/Screen';
import { TextField } from '../../components/ui/TextField';
import { NOTES_MAX, useBodyStatsStore, WEIGHT_KG_MAX, WEIGHT_KG_MIN } from '../../store/bodyStatsStore';
import { useSetting } from '../../store/settingsStore';
import { useTheme } from '../../theme/ThemeProvider';
import { confirmAction } from '../../utils/confirm';
import { addDays, todayKey } from '../../utils/date';
import { formatNumber, parseNumber } from '../../utils/format';
import { kgToLb, parseWeightInput, toBodyWeight } from '../../utils/units';

const NUMBER_ERROR = 'Enter a number, for example 72.5.';
const asText = (value) => (value === null || value === undefined ? '' : formatNumber(value));

/** The store reports limits in kg; say them in the unit the user is typing in. */
function weightRangeError(unit) {
  const [min, max] =
    unit === 'lb' ? [Math.ceil(kgToLb(WEIGHT_KG_MIN)), Math.floor(kgToLb(WEIGHT_KG_MAX))] : [WEIGHT_KG_MIN, WEIGHT_KG_MAX];
  return `Weight must be between ${min} and ${max} ${unit}.`;
}

/** Add a body stats entry, or edit one when route.params.entryId is set. */
export function BodyStatFormScreen({ navigation, route }) {
  const theme = useTheme();
  const entryId = route.params?.entryId ?? null;
  const unit = useSetting('unit_system');
  // Read once: the form edits a draft, and a sync in the background must not overwrite typing.
  const [entry] = useState(() => {
    const row = entryId ? useBodyStatsStore.getState().entries[entryId] : null;
    return row && !row.deleted_at ? row : null;
  });

  const savedWeight = asText(toBodyWeight(entry?.weight_kg, unit));
  const [date, setDate] = useState(entry?.measured_on ?? todayKey());
  const [weight, setWeight] = useState(savedWeight);
  const [fat, setFat] = useState(asText(entry?.body_fat_pct));
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [photo, setPhoto] = useState(undefined); // see PhotoField
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  if (entryId && !entry) {
    return (
      <EmptyState
        title="This entry is gone"
        message="It may have been deleted on another device."
        actionLabel="Go back"
        onAction={() => navigation.goBack()}
      />
    );
  }

  async function save() {
    const found = {};
    let weightKg = null;
    // Keep the exact stored value if the text was not touched (display rounds to 0.1).
    if (weight === savedWeight) weightKg = entry?.weight_kg ?? null;
    else if (weight.trim()) {
      weightKg = parseWeightInput(weight, unit);
      if (weightKg === null) found.weightKg = NUMBER_ERROR;
    }
    let bodyFatPct = null;
    if (fat.trim()) {
      bodyFatPct = parseNumber(fat);
      if (bodyFatPct === null) found.bodyFatPct = NUMBER_ERROR;
    }
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }

    setSaving(true);
    try {
      const values = { measuredOn: date.trim(), weightKg, bodyFatPct, notes, photo };
      const store = useBodyStatsStore.getState();
      const result = entry ? await store.updateEntry(entry.id, values) : await store.addEntry(values);
      if (result.ok) {
        navigation.goBack();
        return;
      }
      setErrors(result.errors.weightKg ? { ...result.errors, weightKg: weightRangeError(unit) } : result.errors);
    } catch {
      setErrors({ form: "Couldn't save that on this phone. Please try again." });
    }
    setSaving(false);
  }

  async function remove() {
    const confirmed = await confirmAction({
      title: 'Delete this entry?',
      message: entry.photo_path ? 'Its photo is deleted too. This cannot be undone.' : 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!confirmed) return;
    setSaving(true);
    try {
      await useBodyStatsStore.getState().deleteEntry(entry.id);
      navigation.goBack();
    } catch {
      setErrors({ form: "Couldn't delete that on this phone. Please try again." });
      setSaving(false);
    }
  }

  const today = todayKey();
  const days = [
    { label: 'Today', key: today },
    { label: 'Yesterday', key: addDays(today, -1) },
  ];

  return (
    <Screen width="form" testID="body-stat-form">
      <Banner tone="error" message={errors.form} testID="form-error" />
      <TextField
        label={`Weight (${unit})`}
        value={weight}
        onChangeText={setWeight}
        error={errors.weightKg}
        keyboardType="decimal-pad"
        placeholder={unit === 'lb' ? '160.5' : '72.5'}
        testID="weight-input"
      />
      <TextField
        label="Body fat % (optional)"
        value={fat}
        onChangeText={setFat}
        error={errors.bodyFatPct}
        keyboardType="decimal-pad"
        testID="fat-input"
      />

      <TextField
        label="Date"
        hint="Year-month-day, for example 2026-12-07"
        value={date}
        onChangeText={setDate}
        error={errors.measuredOn}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        testID="date-input"
        style={{ marginBottom: theme.spacing.sm }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: theme.spacing.sm }}>
        {days.map((d) => (
          <Chip key={d.key} label={d.label} selected={date === d.key} onPress={() => setDate(d.key)} />
        ))}
      </View>

      <PhotoField value={photo} storedPath={entry?.photo_path} onChange={setPhoto} />

      <TextField
        label="Notes (optional)"
        value={notes}
        onChangeText={setNotes}
        error={errors.notes}
        maxLength={NOTES_MAX}
        multiline
        testID="notes-input"
      />

      <Button title={entry ? 'Save changes' : 'Save entry'} onPress={save} loading={saving} testID="save-entry" />
      {entry ? (
        <Button
          title="Delete entry"
          variant="ghost"
          onPress={remove}
          disabled={saving}
          testID="delete-entry"
          style={{ marginTop: theme.spacing.sm }}
        />
      ) : null}
      <AppText variant="caption" color="textMuted" align="center" style={{ marginTop: theme.spacing.md }}>
        Saved on this phone first, then synced to your account.
      </AppText>
    </Screen>
  );
}

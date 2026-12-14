import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { formatNumber, parseNumber } from '../../utils/format';
import { toLoggedWeight, toStorageKg } from '../../utils/units';
import { AppText } from '../ui/AppText';

// Column sizes shared by the rows and their header, so the two line up.
const NUMBER_WIDTH = 36;
const REMOVE_WIDTH = 32;
const WEIGHT_FLEX = 3; // weights are longer than reps ("202.5" vs "8")
const REPS_FLEX = 2;

/**
 * Numeric input that writes every valid keystroke straight to the store (offline-first, no save button)
 * but keeps the raw text while focused, so "62." is not reformatted under the user's thumb.
 */
function NumberInput({ value, onChange, decimal = false, flex = 1, label, testID }) {
  const theme = useTheme();
  const { colors, radius, spacing, hitTarget, typography } = theme;
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');
  const shown = focused ? text : value ? formatNumber(value) : '';

  return (
    <View style={[styles.inputWrap, { flex, marginRight: spacing.sm }]}>
      <TextInput
        value={shown}
        placeholder="0"
        placeholderTextColor={colors.placeholder}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        returnKeyType="done"
        selectTextOnFocus
        maxLength={decimal ? 7 : 5}
        accessibilityLabel={label}
        testID={testID}
        onFocus={() => {
          setText(value ? formatNumber(value) : '');
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
          if (text.trim() === '') onChange(0);
        }}
        onChangeText={(t) => {
          setText(t);
          const n = parseNumber(t);
          if (n !== null) onChange(decimal ? n : Math.round(n));
        }}
        style={[
          typography.label,
          styles.input,
          {
            minHeight: hitTarget - 4,
            borderRadius: radius.md,
            borderColor: focused ? colors.primary : colors.borderStrong,
            backgroundColor: colors.inputBackground,
            color: colors.text,
            paddingHorizontal: spacing.xs,
          },
        ]}
      />
    </View>
  );
}

/** Column names above the sets. Units are said once here, which leaves narrow rows room for the numbers. */
export function SetRowHeader({ tracking = 'weight_reps', unit = 'kg' }) {
  const { spacing, hitTarget } = useTheme();
  const columns =
    tracking === 'duration'
      ? [['Seconds', 1]]
      : tracking === 'weight_reps'
        ? [[unit, WEIGHT_FLEX], ['Reps', REPS_FLEX]]
        : [['Reps', REPS_FLEX]];
  return (
    <View style={[styles.row, { paddingHorizontal: spacing.xs }]}>
      <AppText variant="caption" color="textMuted" style={[styles.columnName, { width: NUMBER_WIDTH, marginRight: spacing.xs }]}>
        Set
      </AppText>
      {columns.map(([name, flex]) => (
        <AppText key={name} variant="caption" color="textMuted" style={[styles.columnName, { flex, marginRight: spacing.sm }]}>
          {name}
        </AppText>
      ))}
      <View style={{ width: hitTarget - 4 + spacing.xs + REMOVE_WIDTH }} />
    </View>
  );
}

/**
 * One logged set. Layout depends on how the exercise is tracked:
 *  weight_reps: [kg or lb] [reps] · bodyweight_reps: [reps] · duration: [seconds]
 * Weights are typed and shown in `unit` but always handed to onChange in kg.
 * Tapping the set number toggles warm-up ("W").
 */
export function SetRow({ set, tracking = 'weight_reps', unit = 'kg', onChange, onToggleComplete, onRemove, testID }) {
  const theme = useTheme();
  const { colors, radius, spacing, hitTarget } = theme;
  const done = Boolean(set.completed_at);
  const label = set.is_warmup ? 'Warm-up set' : `Set ${set.set_number}`;
  const id = testID ?? `set-${set.id}`;

  return (
    <View
      testID={id}
      style={[
        styles.row,
        {
          paddingVertical: spacing.xs,
          paddingHorizontal: spacing.xs,
          borderRadius: radius.md,
          backgroundColor: done ? colors.successSoft : 'transparent',
        },
      ]}
    >
      <Pressable
        onPress={() => onChange({ is_warmup: !set.is_warmup })}
        accessibilityRole="button"
        accessibilityLabel={`${label}. Double tap to mark as ${set.is_warmup ? 'a working set' : 'a warm-up'}`}
        testID={`${id}-warmup`}
        style={[styles.number, { width: NUMBER_WIDTH, minHeight: hitTarget, marginRight: spacing.xs }]}
      >
        <AppText variant="label" color={set.is_warmup ? 'warning' : 'textMuted'}>
          {set.is_warmup ? 'W' : set.set_number}
        </AppText>
      </Pressable>

      {tracking === 'duration' ? (
        <NumberInput
          value={set.duration_seconds ?? 0}
          onChange={(duration_seconds) => onChange({ duration_seconds })}
          label={`${label} seconds`}
          testID={`${id}-seconds`}
        />
      ) : (
        <>
          {tracking === 'weight_reps' ? (
            <NumberInput
              value={toLoggedWeight(set.weight_kg, unit)}
              onChange={(weight) => onChange({ weight_kg: toStorageKg(weight, unit) })}
              decimal
              flex={WEIGHT_FLEX}
              label={`${label} weight in ${unit === 'lb' ? 'pounds' : 'kilograms'}`}
              testID={`${id}-weight`}
            />
          ) : null}
          <NumberInput
            value={set.reps}
            onChange={(reps) => onChange({ reps })}
            label={`${label} reps`}
            flex={REPS_FLEX}
            testID={`${id}-reps`}
          />
        </>
      )}

      <Pressable
        onPress={onToggleComplete}
        accessibilityRole="checkbox"
        accessibilityLabel={`${label} done`}
        accessibilityState={{ checked: done }}
        testID={`${id}-done`}
        style={({ pressed }) => [
          styles.check,
          {
            width: hitTarget - 4,
            height: hitTarget - 4,
            borderRadius: radius.md,
            borderColor: done ? colors.success : colors.borderStrong,
            backgroundColor: done ? colors.success : pressed ? colors.surfaceAlt : colors.surface,
          },
        ]}
      >
        <AppText variant="heading" color={done ? 'onPrimary' : 'textMuted'}>
          ✓
        </AppText>
      </Pressable>

      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${label.toLowerCase()}`}
        hitSlop={4}
        testID={`${id}-remove`}
        style={[styles.number, { width: REMOVE_WIDTH, minHeight: hitTarget, marginLeft: spacing.xs }]}
      >
        <AppText variant="label" color="textMuted">
          ✕
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  number: { alignItems: 'center', justifyContent: 'center' },
  columnName: { textAlign: 'center' },
  inputWrap: { flexDirection: 'row', alignItems: 'center' },
  // minWidth 0: browsers give inputs a default width they won't shrink below, so the boxes overlapped.
  input: { flex: 1, minWidth: 0, borderWidth: 1, textAlign: 'center', paddingVertical: 0 },
  check: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});

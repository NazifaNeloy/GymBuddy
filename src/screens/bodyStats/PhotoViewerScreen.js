import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { ProgressPhoto } from '../../components/bodyStats/ProgressPhoto';
import { EmptyState } from '../../components/states/EmptyState';
import { AppText } from '../../components/ui/AppText';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { selectPhotoEntries, useBodyStatsStore } from '../../store/bodyStatsStore';
import { useSetting } from '../../store/settingsStore';
import { useTheme } from '../../theme/ThemeProvider';
import { formatDate } from '../../utils/date';
import { formatBodyWeight } from '../../utils/units';

/** One progress photo at full size, with buttons to step through the others by date. */
export function PhotoViewerScreen({ navigation, route }) {
  const theme = useTheme();
  const unit = useSetting('unit_system');
  const entries = useBodyStatsStore((s) => s.entries);
  const photos = useMemo(() => selectPhotoEntries({ entries }), [entries]); // newest first
  const [entryId, setEntryId] = useState(route.params?.entryId);

  const index = photos.findIndex((e) => e.id === entryId);
  if (index === -1) {
    return (
      <EmptyState
        title="This photo is gone"
        message="It was removed from your log."
        actionLabel="Back to body stats"
        onAction={() => navigation.goBack()}
      />
    );
  }

  const entry = photos[index];
  const older = photos[index + 1];
  const newer = photos[index - 1];
  const weight = entry.weight_kg === null ? '' : ` · ${formatBodyWeight(entry.weight_kg, unit)}`;

  return (
    <Screen scroll={false} testID="photo-viewer" style={{ flex: 1, paddingVertical: theme.spacing.lg }}>
      <ProgressPhoto
        path={entry.photo_path}
        label={`Progress photo, ${formatDate(entry.measured_on)}`}
        resizeMode="contain"
        canRetry
        style={{ flex: 1 }}
      />
      <View style={{ marginVertical: theme.spacing.md }} accessibilityLiveRegion="polite">
        <AppText variant="heading" align="center" testID="photo-caption">
          {formatDate(entry.measured_on)}
          {weight}
        </AppText>
        <AppText variant="caption" color="textMuted" align="center">
          Photo {photos.length - index} of {photos.length}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <Button title="← Older" variant="secondary" disabled={!older} onPress={() => setEntryId(older.id)} style={{ flex: 1 }} testID="photo-older" />
        <Button title="Newer →" variant="secondary" disabled={!newer} onPress={() => setEntryId(newer.id)} style={{ flex: 1 }} testID="photo-newer" />
      </View>
      <Button
        title="Edit entry"
        variant="ghost"
        onPress={() => navigation.navigate('BodyStatForm', { entryId: entry.id })}
        style={{ marginTop: theme.spacing.sm }}
      />
    </Screen>
  );
}

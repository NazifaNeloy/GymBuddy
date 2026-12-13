import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { EntryRow } from '../../components/bodyStats/EntryRow';
import { ProgressPhoto } from '../../components/bodyStats/ProgressPhoto';
import { formatChange } from '../../components/charts/TrendChart';
import { WeightChart } from '../../components/charts/WeightChart';
import { StatTile } from '../../components/progress/StatTile';
import { EmptyState } from '../../components/states/EmptyState';
import { ErrorState } from '../../components/states/ErrorState';
import { LoadingState } from '../../components/states/LoadingState';
import { OfflineBanner } from '../../components/states/OfflineBanner';
import { SyncStatus } from '../../components/states/SyncStatus';
import { AppText } from '../../components/ui/AppText';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { useResponsive } from '../../hooks/useResponsive';
import { syncNow } from '../../services/sync/syncEngine';
import { selectBodyStats, selectPhotoEntries, selectWeightSeries, useBodyStatsStore } from '../../store/bodyStatsStore';
import { useSetting } from '../../store/settingsStore';
import { useSyncStore } from '../../store/syncStore';
import { useTheme } from '../../theme/ThemeProvider';
import { formatDate } from '../../utils/date';
import { formatNumber } from '../../utils/format';
import { formatBodyWeight, toBodyWeight } from '../../utils/units';
import { weightChange } from '../../utils/weightTrend';

const PHOTO_PREVIEW = 6;
const LOG_PAGE = 10;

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

export function BodyStatsScreen({ navigation }) {
  const theme = useTheme();
  const { isTablet } = useResponsive();
  const entries = useBodyStatsStore((s) => s.entries);
  const unit = useSetting('unit_system');
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const syncError = useSyncStore((s) => s.lastError);
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  const [logLimit, setLogLimit] = useState(LOG_PAGE);

  const log = useMemo(() => selectBodyStats({ entries }), [entries]);
  const photos = useMemo(() => selectPhotoEntries({ entries }), [entries]);
  const series = useMemo(() => selectWeightSeries({ entries }), [entries]);

  const add = () => navigation.navigate('BodyStatForm', {});

  if (log.length === 0) {
    // Nothing on this phone: that only means "no entries" once a sync has finished.
    if (!lastSyncedAt && !syncError) return <LoadingState message="Loading your body stats…" />;
    if (!lastSyncedAt) {
      return (
        <Screen testID="body-stats-error">
          <ErrorState title="Couldn't load your body stats" message={syncError} onRetry={() => syncNow()} />
          {/* Logging never waits for the network. */}
          <Button title="Add an entry anyway" variant="secondary" onPress={add} testID="add-entry" />
        </Screen>
      );
    }
    return (
      <EmptyState
        title="Nothing logged yet"
        message="Log your weight now and then, and add photos if you like. Photos stay private."
        actionLabel="Add your first entry"
        onAction={add}
      />
    );
  }

  const latest = series[series.length - 1];
  const change = weightChange(series, 30);
  const latestFat = log.find((e) => e.body_fat_pct !== null);
  const gap = theme.spacing.md;
  const tile = { flexGrow: 1, flexBasis: isTablet ? '30%' : '45%', margin: gap / 2 };
  const photoWidth = isTablet ? `${100 / 6}%` : `${100 / 3}%`;
  const shownPhotos = showAllPhotos ? photos : photos.slice(0, PHOTO_PREVIEW);

  return (
    <Screen testID="body-stats-screen">
      <OfflineBanner message="You're offline. Entries are saved on this phone and will sync later." />
      <Button title="Add entry" onPress={add} testID="add-entry" />
      <SyncStatus style={{ marginTop: theme.spacing.sm, marginBottom: theme.spacing.md }} />

      {latest || latestFat ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 }}>
          {latest ? (
            <StatTile
              label="Weight"
              value={formatBodyWeight(latest.weightKg, unit)}
              detail={formatDate(latest.date)}
              style={tile}
              testID="stat-weight"
            />
          ) : null}
          {change ? (
            <StatTile
              label="Last 30 days"
              value={formatChange(toBodyWeight(latest.weightKg, unit) - toBodyWeight(latest.weightKg - change.changeKg, unit), unit)}
              detail={`Since ${formatDate(change.since)}`}
              style={tile}
              testID="stat-change"
            />
          ) : null}
          {latestFat ? (
            <StatTile
              label="Body fat"
              value={`${formatNumber(latestFat.body_fat_pct)}%`}
              detail={formatDate(latestFat.measured_on)}
              style={tile}
              testID="stat-fat"
            />
          ) : null}
        </View>
      ) : null}

      {latest ? (
        <View style={{ marginTop: theme.spacing.xl }}>
          <WeightChart series={series} unit={unit} />
        </View>
      ) : null}

      {photos.length > 0 ? (
        <Section title="Progress photos">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -theme.spacing.xs }}>
            {shownPhotos.map((e) => (
              <Pressable
                key={e.id}
                onPress={() => navigation.navigate('PhotoViewer', { entryId: e.id })}
                accessibilityRole="button"
                accessibilityLabel={`Open photo from ${formatDate(e.measured_on)}`}
                testID={`photo-${e.id}`}
                style={{ width: photoWidth, padding: theme.spacing.xs }}
              >
                <ProgressPhoto path={e.photo_path} label={`Progress photo, ${formatDate(e.measured_on)}`} style={{ width: '100%', aspectRatio: 3 / 4 }} />
                <AppText variant="caption" color="textMuted" align="center">
                  {formatDate(e.measured_on)}
                </AppText>
              </Pressable>
            ))}
          </View>
          {photos.length > PHOTO_PREVIEW ? (
            <Button
              title={showAllPhotos ? 'Show fewer' : `Show all ${photos.length} photos`}
              variant="ghost"
              onPress={() => setShowAllPhotos((v) => !v)}
            />
          ) : null}
        </Section>
      ) : null}

      <Section title="Log">
        {log.slice(0, logLimit).map((e) => (
          <EntryRow key={e.id} entry={e} unit={unit} onPress={() => navigation.navigate('BodyStatForm', { entryId: e.id })} />
        ))}
        {log.length > logLimit ? (
          <Button title="Show older entries" variant="ghost" onPress={() => setLogLimit((n) => n + LOG_PAGE)} testID="log-more" />
        ) : null}
      </Section>
    </Screen>
  );
}

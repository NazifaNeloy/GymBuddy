import { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { pickPhoto } from '../../services/storage/photos';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { ProgressPhoto } from './ProgressPhoto';

/**
 * Choose, take, replace or remove the photo of an entry.
 * value: undefined = keep the stored photo (if any), null = no photo, { uri, mimeType } = new photo.
 */
export function PhotoField({ value, storedPath, onChange }) {
  const theme = useTheme();
  const [error, setError] = useState(null);
  const showsStored = value === undefined && Boolean(storedPath);
  const hasPhoto = Boolean(value) || showsStored;
  const frame = { width: 150, aspectRatio: 3 / 4, borderRadius: theme.radius.md, marginBottom: theme.spacing.sm };

  async function pick(source) {
    setError(null);
    try {
      const photo = await pickPhoto(source);
      if (photo) onChange(photo); // null = cancelled, keep what was there
    } catch (e) {
      setError(e?.name === 'PhotoError' ? e.message : "Couldn't open your photos. Please try again.");
    }
  }

  return (
    <View style={{ marginBottom: theme.spacing.lg }}>
      <AppText variant="label" style={{ marginBottom: theme.spacing.xs }}>
        Progress photo
      </AppText>
      {value ? (
        <Image source={{ uri: value.uri }} accessible accessibilityLabel="New progress photo" style={frame} testID="photo-preview" />
      ) : null}
      {showsStored ? <ProgressPhoto path={storedPath} label="Saved progress photo" style={frame} testID="photo-stored" /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        <Button title={hasPhoto ? 'Replace photo' : 'Choose photo'} variant="secondary" onPress={() => pick('library')} testID="photo-choose" />
        {Platform.OS === 'web' ? null : (
          <Button title="Take photo" variant="secondary" onPress={() => pick('camera')} testID="photo-take" />
        )}
        {hasPhoto ? (
          <Button title="Remove" variant="ghost" onPress={() => onChange(storedPath ? null : undefined)} testID="photo-remove" />
        ) : null}
      </View>
      <AppText
        variant="caption"
        color={error ? 'danger' : 'textMuted'}
        accessibilityLiveRegion="polite"
        style={{ marginTop: theme.spacing.xs }}
      >
        {error ?? 'Photos are private. Only you can see them.'}
      </AppText>
    </View>
  );
}

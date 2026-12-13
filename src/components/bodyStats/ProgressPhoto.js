import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { useProgressPhoto } from '../../hooks/useProgressPhoto';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';

/** A stored progress photo with its own loading and unavailable states. Size it through `style`. */
export function ProgressPhoto({ path, label, resizeMode = 'cover', canRetry = false, style, testID }) {
  const theme = useTheme();
  const { uri, status, isOffline, retry, onError } = useProgressPhoto(path);

  return (
    <View
      testID={testID}
      style={[
        styles.frame,
        { backgroundColor: theme.colors.surfaceAlt, borderRadius: theme.radius.md, padding: theme.spacing.sm },
        style,
      ]}
    >
      {status === 'loading' ? <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Loading photo" /> : null}
      {status === 'unavailable' ? (
        <>
          <AppText variant="caption" color="textMuted" align="center">
            {isOffline ? 'Go online to see this photo' : "Photo couldn't load"}
          </AppText>
          {canRetry ? <Button title="Try again" variant="ghost" onPress={retry} /> : null}
        </>
      ) : null}
      {status === 'ready' ? (
        <Image
          source={{ uri }}
          onError={onError}
          resizeMode={resizeMode}
          accessible
          accessibilityRole="image"
          accessibilityLabel={label}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});

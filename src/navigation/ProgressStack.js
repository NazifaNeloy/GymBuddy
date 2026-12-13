import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BodyStatFormScreen } from '../screens/bodyStats/BodyStatFormScreen';
import { BodyStatsScreen } from '../screens/bodyStats/BodyStatsScreen';
import { PhotoViewerScreen } from '../screens/bodyStats/PhotoViewerScreen';
import { ProgressScreen } from '../screens/progress/ProgressScreen';

const Stack = createNativeStackNavigator();

/** Progress tab: training progress, and body stats (weight log and photos) one level down. */
export function ProgressStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShadowVisible: false }}>
      <Stack.Screen name="Progress" component={ProgressScreen} />
      <Stack.Screen name="BodyStats" component={BodyStatsScreen} options={{ title: 'Body stats' }} />
      <Stack.Screen
        name="BodyStatForm"
        component={BodyStatFormScreen}
        options={({ route }) => ({ title: route.params?.entryId ? 'Edit entry' : 'Add entry' })}
      />
      <Stack.Screen name="PhotoViewer" component={PhotoViewerScreen} options={{ title: 'Progress photo' }} />
    </Stack.Navigator>
  );
}

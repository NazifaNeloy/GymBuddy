import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useResponsive } from '../hooks/useResponsive';
import { HomeScreen } from '../screens/home/HomeScreen';
import { ProfileSettingsScreen } from '../screens/settings/ProfileSettingsScreen';
import { useTheme } from '../theme/ThemeProvider';
import { ExercisesStack } from './ExercisesStack';
import { WorkoutStack } from './WorkoutStack';

const Tab = createBottomTabNavigator();

/**
 * Signed-in app shell. Phones get a bottom tab bar; tablets get a side rail.
 * The Progress tab is added in its own step.
 */
export function MainTabs() {
  const theme = useTheme();
  const { isTablet } = useResponsive();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarPosition: isTablet ? 'left' : 'bottom',
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        // Soft highlight so the active label stays readable in the tablet side rail.
        tabBarActiveBackgroundColor: theme.colors.primarySoft,
        tabBarStyle: [
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          isTablet && { width: 200, paddingTop: theme.spacing.lg },
        ],
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: theme.typography.label,
      }}
    >
      <Tab.Screen name="HomeTab" component={HomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="WorkoutTab" component={WorkoutStack} options={{ title: 'Workout' }} />
      <Tab.Screen name="ExercisesTab" component={ExercisesStack} options={{ title: 'Exercises' }} />
      <Tab.Screen name="ProfileTab" component={ProfileSettingsScreen} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  );
}

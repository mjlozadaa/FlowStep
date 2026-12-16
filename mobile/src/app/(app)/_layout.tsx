import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/contexts/auth-context';
import { useReminders } from '@/hooks/use-reminders';

export default function AppLayout() {
  const { token } = useAuth();
  useReminders(token);

  // Si no hay token, redirigimos al login de forma limpia
  if (!token) {
    return <Redirect href="/login" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="schedule" />
      <Stack.Screen name="create-goal" />
      <Stack.Screen name="generating-plan" />
      <Stack.Screen name="goal-plan" />
      <Stack.Screen name="goal-success" />
      <Stack.Screen name="progress-analytics" />
      <Stack.Screen name="stage-detail" />
      <Stack.Screen name="activity-detail" />
      <Stack.Screen name="study-session" />
      <Stack.Screen name="activity-history" />
      <Stack.Screen name="archived-goals" />
      <Stack.Screen name="weekly-summary" />
      <Stack.Screen name="recommendation" />
      <Stack.Screen name="alternatives" />
      <Stack.Screen name="evaluation" />
      <Stack.Screen name="availability" />
    </Stack>
  );
}
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import Constants from 'expo-constants';
import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { completeFromUrl, useSession } from '@/lib/auth';
import { useContent } from '@/lib/content';
import { registerPushToken } from '@/lib/notifications';
import { initPurchases } from '@/lib/purchases';
import { syncProgress } from '@/lib/sync';
import { useProgress } from '@/store/progress';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_700Bold });
  const { c, isDark } = useTheme();
  const refresh = useContent((s) => s.refresh);
  const session = useSession();
  const xp = useProgress((s) => s.xp);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);

  useEffect(() => {
    refresh();
    const sub = Linking.addEventListener('url', ({ url }) => completeFromUrl(url));
    Linking.getInitialURL().then((u) => {
      if (u) completeFromUrl(u);
    });
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    initPurchases(session?.user.id).catch(() => {});
    if (session) {
      refresh();
      registerPushToken(Constants.expoConfig?.extra?.eas?.projectId).catch(() => {});
    }
  }, [session, refresh]);

  // Synchronise la progression quand elle change (et que l'utilisateur est connecté).
  useEffect(() => {
    if (session) syncProgress().catch(() => {});
  }, [session, xp]);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.bg },
          animation: 'slide_from_right',
          animationDuration: 280,
        }}
      >
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="abonnement" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="quiz/[id]" options={{ gestureEnabled: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}

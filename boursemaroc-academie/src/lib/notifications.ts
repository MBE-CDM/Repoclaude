import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Les notifications ne sont pas prises en charge sur le web : le gestionnaire n'est installé que sur mobile.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

const REMINDER_ID = 'rappel-lecon-du-jour';

export async function askPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('rappels', {
      name: 'Rappels de leçon',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

/** Rappel local quotidien : il fonctionne même hors ligne. */
export async function scheduleDailyReminder(hour: number, minute: number) {
  if (Platform.OS === 'web') return;
  await cancelDailyReminder();
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: 'Votre leçon du jour vous attend',
      body: '5 minutes pour garder votre série et progresser.',
      data: { url: '/' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'rappels' },
  });
}

export async function cancelDailyReminder() {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => {});
}

/** Enregistre le jeton Expo Push pour l'actualité pédagogique envoyée par le serveur. */
export async function registerPushToken(projectId?: string) {
  if (Platform.OS === 'web' || !Device.isDevice || !supabase || !projectId || projectId.startsWith('REMPLACER')) return;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return;
  await supabase.from('push_tokens').upsert({ user_id: user.user.id, token, platform: Platform.OS }, { onConflict: 'token' });
}

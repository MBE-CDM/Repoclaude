/**
 * Version web : les notifications ne sont pas prises en charge par le navigateur dans Expo,
 * et le simple import d'expo-notifications y produit des avertissements. Fonctions sans effet.
 */
export async function askPermission(): Promise<boolean> {
  return false;
}
export async function scheduleDailyReminder(_hour: number, _minute: number) {}
export async function cancelDailyReminder() {}
export async function registerPushToken(_projectId?: string) {}

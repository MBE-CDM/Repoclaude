import { Platform } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';
import { useSettings } from '@/store/settings';

/** Identifiant du droit d'accès configuré dans RevenueCat. */
export const ENTITLEMENT = 'premium';

export interface Plan {
  id: string;
  label: string;
  price: string;
  period: 'mensuel' | 'annuel';
  raw?: PurchasesPackage;
}

let configured = false;

function apiKey() {
  return Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
}

export function purchasesAvailable(): boolean {
  const k = apiKey();
  return !!k && !k.endsWith('REMPLACER');
}

export async function initPurchases(userId?: string) {
  if (configured || !purchasesAvailable()) return;
  Purchases.configure({ apiKey: apiKey()!, appUserID: userId });
  configured = true;
  await refreshEntitlement();
}

export async function refreshEntitlement() {
  if (!configured) return;
  const info = await Purchases.getCustomerInfo();
  useSettings.getState().set({ isPremium: !!info.entitlements.active[ENTITLEMENT] });
}

/** Offres Premium définies dans App Store Connect / Google Play Console et regroupées dans RevenueCat. */
export async function getPlans(): Promise<Plan[]> {
  if (!configured) return [];
  const offerings = await Purchases.getOfferings();
  return (offerings.current?.availablePackages ?? []).map((p) => ({
    id: p.identifier,
    label: p.packageType === 'ANNUAL' ? 'Annuel' : 'Mensuel',
    price: p.product.priceString,
    period: p.packageType === 'ANNUAL' ? 'annuel' : 'mensuel',
    raw: p,
  }));
}

export async function buy(plan: Plan): Promise<boolean> {
  if (!plan.raw) return false;
  try {
    const { customerInfo } = await Purchases.purchasePackage(plan.raw);
    const ok = !!customerInfo.entitlements.active[ENTITLEMENT];
    useSettings.getState().set({ isPremium: ok });
    return ok;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return false;
    throw e;
  }
}

export async function restore(): Promise<boolean> {
  if (!configured) return false;
  const info = await Purchases.restorePurchases();
  const ok = !!info.entitlements.active[ENTITLEMENT];
  useSettings.getState().set({ isPremium: ok });
  return ok;
}

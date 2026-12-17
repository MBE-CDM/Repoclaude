/**
 * Achats intégrés iOS / Android : désactivés dans la version 1.
 *
 * L'offre Premium n'est affichée que si purchasesAvailable() renvoie true. Ici elle renvoie false :
 * les modules payants s'affichent « Bientôt » et aucune offre inutilisable n'est montrée (règle 2.1).
 *
 * Pour ouvrir l'abonnement : `npx expo install react-native-purchases`, puis rétablir l'implémentation
 * RevenueCat (configure, getOfferings, purchasePackage, restorePurchases) décrite dans docs/PUBLICATION.md,
 * section « Abonnements ». L'interface ci-dessous reste identique.
 */
export const ENTITLEMENT = 'premium';

export interface Plan {
  id: string;
  label: string;
  price: string;
  period: 'mensuel' | 'annuel';
}

export function purchasesAvailable(): boolean {
  return false;
}

export async function initPurchases(_userId?: string) {}

export async function refreshEntitlement() {}

export async function getPlans(): Promise<Plan[]> {
  return [];
}

export async function buy(_plan: Plan): Promise<boolean> {
  return false;
}

export async function restore(): Promise<boolean> {
  return false;
}

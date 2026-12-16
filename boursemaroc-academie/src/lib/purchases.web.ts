import { useSettings } from '@/store/settings';
import { supabase } from './supabase';

/**
 * Sur le web, les stores ne sont pas disponibles : le paiement passe par CMI.
 * La fonction Supabase `cmi-checkout` enregistre la commande et renvoie les champs signés à poster vers CMI ;
 * `cmi-callback` reçoit la confirmation de CMI et active l'abonnement dans la table subscriptions.
 */
export const ENTITLEMENT = 'premium';

export interface Plan {
  id: string;
  label: string;
  price: string;
  period: 'mensuel' | 'annuel';
}

export function purchasesAvailable(): boolean {
  return !!supabase;
}

export async function initPurchases() {
  await refreshEntitlement();
}

export async function refreshEntitlement() {
  if (!supabase) return;
  const { data } = await supabase.from('subscriptions').select('status,current_period_end').eq('status', 'active').limit(1);
  const active = !!data?.some((s) => new Date(s.current_period_end) > new Date());
  useSettings.getState().set({ isPremium: active });
}

export async function getPlans(): Promise<Plan[]> {
  if (!supabase) return [];
  const { data } = await supabase.from('plans').select('id,label,price_mad,period').eq('active', true).order('price_mad');
  return (data ?? []).map((p) => ({ id: p.id, label: p.label, price: `${p.price_mad} MAD`, period: p.period }));
}

export async function buy(plan: Plan): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.functions.invoke('cmi-checkout', { body: { planId: plan.id } });
  if (error || !data?.gateway) throw error ?? new Error('Paiement indisponible');
  // Redirige vers la page de paiement sécurisée CMI ; le retour se fait sur /abonnement?paiement=ok.
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = data.gateway;
  Object.entries(data.params as Record<string, string>).forEach(([name, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  });
  document.body.appendChild(form);
  form.submit();
  return false;
}

export async function restore(): Promise<boolean> {
  await refreshEntitlement();
  return useSettings.getState().isPremium;
}

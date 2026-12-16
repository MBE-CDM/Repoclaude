// Notification serveur à serveur de CMI après paiement. Vérifie la signature puis active l'abonnement.
import { cmiHash, safeEqual } from '../_shared/cmi.ts';
import { serviceClient } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));

  const expected = await cmiHash(params, Deno.env.get('CMI_STORE_KEY')!);
  if (!params.HASH || !safeEqual(expected, params.HASH)) return new Response('FAILURE', { status: 400 });

  const db = serviceClient();
  const { data: sub } = await db.from('subscriptions').select('id, plan_id, plans(period)').eq('id', params.oid).single();
  if (!sub) return new Response('FAILURE', { status: 404 });

  if (params.ProcReturnCode === '00' && params.Response === 'Approved') {
    const months = (sub as unknown as { plans: { period: string } }).plans.period === 'annuel' ? 12 : 1;
    const end = new Date();
    end.setMonth(end.getMonth() + months);
    await db.from('subscriptions').update({ status: 'active', external_id: params.TransId ?? null, current_period_end: end.toISOString() }).eq('id', sub.id);
    return new Response('ACTION=POSTAUTH');
  }
  await db.from('subscriptions').update({ status: 'cancelled' }).eq('id', sub.id);
  return new Response('APPROVED');
});

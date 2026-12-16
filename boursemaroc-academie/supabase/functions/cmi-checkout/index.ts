// Prépare un paiement CMI (web) : enregistre la commande et renvoie les champs signés à poster vers CMI.
// Secrets : CMI_CLIENT_ID, CMI_STORE_KEY, CMI_GATEWAY_URL, APP_URL.
import { cmiHash } from '../_shared/cmi.ts';
import { cors, json, requireUser, serviceClient } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await requireUser(req);
  if (!user) return json({ error: 'Non authentifié' }, 401);
  const { planId } = await req.json().catch(() => ({}));

  const db = serviceClient();
  const { data: plan } = await db.from('plans').select('*').eq('id', planId).eq('active', true).single();
  if (!plan) return json({ error: 'Offre inconnue' }, 400);

  const { data: sub, error } = await db
    .from('subscriptions')
    .insert({ user_id: user.id, source: 'cmi', plan_id: plan.id, status: 'pending' })
    .select('id')
    .single();
  if (error) return json({ error: error.message }, 500);

  const appUrl = Deno.env.get('APP_URL')!;
  const fnUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1`;
  const params: Record<string, string> = {
    clientid: Deno.env.get('CMI_CLIENT_ID')!,
    amount: Number(plan.price_mad).toFixed(2),
    currency: '504', // MAD
    oid: sub.id,
    okUrl: `${appUrl}/abonnement?paiement=ok`,
    failUrl: `${appUrl}/abonnement?paiement=echec`,
    callbackUrl: `${fnUrl}/cmi-callback`,
    TranType: 'PreAuth',
    storetype: '3D_PAY_HOSTING',
    hashAlgorithm: 'ver3',
    lang: 'fr',
    rnd: crypto.randomUUID(),
    email: user.email ?? '',
    BillToName: user.email ?? 'Client',
    encoding: 'UTF-8',
    AutoRedirect: 'true',
  };
  params.HASH = await cmiHash(params, Deno.env.get('CMI_STORE_KEY')!);

  // Le navigateur poste ces champs signés vers la passerelle CMI (formulaire auto-soumis côté client).
  return json({ gateway: Deno.env.get('CMI_GATEWAY_URL'), params });
});

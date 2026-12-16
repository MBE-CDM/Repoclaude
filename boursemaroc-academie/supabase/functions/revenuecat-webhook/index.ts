// Webhook RevenueCat : reflète dans la table subscriptions les achats App Store et Google Play.
// Secret : REVENUECAT_WEBHOOK_AUTH (valeur de l'en-tête Authorization configurée dans RevenueCat).
import { safeEqual } from '../_shared/cmi.ts';
import { serviceClient } from '../_shared/supabase.ts';

const ACTIVE = ['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION', 'NON_RENEWING_PURCHASE'];
const ENDED = ['EXPIRATION'];
const CANCELLED = ['CANCELLATION'];

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization') ?? '';
  if (!safeEqual(auth, `Bearer ${Deno.env.get('REVENUECAT_WEBHOOK_AUTH')}`)) return new Response('Unauthorized', { status: 401 });

  const { event } = await req.json();
  const userId: string | undefined = event?.app_user_id;
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) return new Response('ignored');

  const status = ACTIVE.includes(event.type) ? 'active' : ENDED.includes(event.type) ? 'expired' : CANCELLED.includes(event.type) ? 'cancelled' : null;
  if (!status) return new Response('ignored');

  const source = event.store === 'APP_STORE' ? 'app_store' : 'play_store';
  const end = event.expiration_at_ms ? new Date(event.expiration_at_ms).toISOString() : null;
  // Une résiliation garde l'accès jusqu'à la fin de la période payée.
  const effective = status === 'cancelled' && end && new Date(end) > new Date() ? 'active' : status;

  await serviceClient()
    .from('subscriptions')
    .upsert(
      { user_id: userId, source, status: effective, external_id: event.original_transaction_id ?? event.transaction_id, current_period_end: end },
      { onConflict: 'source,external_id' },
    );
  return new Response('ok');
});

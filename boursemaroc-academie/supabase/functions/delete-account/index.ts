// Suppression définitive du compte (exigence App Store 5.1.1(v) et droit à l'effacement, loi 09-08).
// Les tables liées à auth.users sont supprimées en cascade.
import { cors, json, requireUser, serviceClient } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await requireUser(req);
  if (!user) return json({ error: 'Non authentifié' }, 401);
  const { error } = await serviceClient().auth.admin.deleteUser(user.id);
  if (error) return json({ error: error.message }, 500);
  return json({ deleted: true });
});

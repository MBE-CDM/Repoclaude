// Délivre le certificat de fin de parcours après vérification côté serveur des 8 quiz réussis.
import { cors, json, requireUser, serviceClient } from '../_shared/supabase.ts';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function code() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const s = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `BMA-${s.slice(0, 5)}-${s.slice(5)}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await requireUser(req);
  if (!user) return json({ error: 'Non authentifié' }, 401);

  const { name } = await req.json().catch(() => ({ name: '' }));
  const fullName = String(name ?? '').trim().slice(0, 60);
  if (fullName.length < 2) return json({ error: 'Nom invalide' }, 400);

  const db = serviceClient();
  const existing = await db.from('certificates').select('full_name, verification_code, issued_at').eq('user_id', user.id).maybeSingle();
  if (existing.data) return json({ name: existing.data.full_name, verification_code: existing.data.verification_code, issued_at: existing.data.issued_at });

  const [{ count: total }, { count: passed }] = await Promise.all([
    db.from('modules').select('id', { count: 'exact', head: true }).eq('published', true),
    db.from('quiz_best').select('module_id', { count: 'exact', head: true }).eq('user_id', user.id).eq('passed', true),
  ]);
  if (!total || (passed ?? 0) < total) return json({ error: `Parcours incomplet : ${passed ?? 0} / ${total ?? 0} modules réussis.` }, 403);

  const { data, error } = await db
    .from('certificates')
    .insert({ user_id: user.id, full_name: fullName, verification_code: code() })
    .select('full_name, verification_code, issued_at')
    .single();
  if (error) return json({ error: error.message }, 500);
  return json({ name: data.full_name, verification_code: data.verification_code, issued_at: data.issued_at });
});

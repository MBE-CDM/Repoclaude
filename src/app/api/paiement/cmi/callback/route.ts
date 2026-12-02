import { handlePaymentCallback } from "@/features/checkout/finalize";

/**
 * Callback serveur-à-serveur CMI (POST application/x-www-form-urlencoded).
 * Authentifié par la signature HASH (pas de session, pas de contrôle d'origine).
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const form = await request.formData();
  const params = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  try {
    const body = await handlePaymentCallback(params);
    return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch (e) {
    console.error("[paiement] erreur callback", e);
    return new Response("FAILURE", { status: 500, headers: { "Content-Type": "text/plain" } });
  }
}

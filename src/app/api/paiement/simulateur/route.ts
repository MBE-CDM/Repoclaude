import { isSimulator } from "@/features/payment";
import { cmiHash } from "@/features/payment/cmi";

/**
 * SIMULATEUR de la page de paiement CMI — développement et tests uniquement
 * (actif seulement si CMI_SIMULATOR="true" et mode test). Aucune saisie de carte :
 * deux boutons simulent l'acceptation ou le refus par la banque.
 */
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export async function POST(request: Request) {
  if (!isSimulator()) return new Response("Simulateur désactivé", { status: 404 });
  const form = Object.fromEntries([...(await request.formData()).entries()].map(([k, v]) => [k, String(v)]));
  const { HASH, ...rest } = form;
  if (HASH !== cmiHash(rest, process.env.CMI_STORE_KEY ?? ""))
    return new Response("Signature invalide", { status: 400 });

  const hidden = Object.entries(form)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join("");
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Simulateur CMI</title>
<style>body{font-family:system-ui;background:#f4f4f2;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;padding:32px;max-width:420px;width:90%}button{width:100%;padding:14px;margin-top:12px;border:0;font-size:15px;cursor:pointer}.ok{background:#141210;color:#fff}.ko{background:#eee}</style></head>
<body><main><p style="color:#8E3B2A;font-size:12px;letter-spacing:.1em">SIMULATEUR — MODE TEST</p><h1 style="font-weight:400">Paiement de ${esc(form.amount ?? "")} MAD</h1>
<p>Commande ${esc(form.oid ?? "")}<br>Ceci remplace la page sécurisée CMI (3D Secure) en développement. Aucune donnée de carte n'est demandée.</p>
<form method="post" action="/api/paiement/simulateur/resultat">${hidden}<button class="ok" name="outcome" value="approved">Simuler un paiement accepté</button><button class="ko" name="outcome" value="declined">Simuler un refus</button></form></main></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

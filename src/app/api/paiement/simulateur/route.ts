import { isSimulator } from "@/features/payment";
import { CMI_CARD_FIELDS, luhnValid } from "@/features/payment/card";
import { cmiHash } from "@/features/payment/cmi";

/**
 * SIMULATEUR de la passerelle CMI — développement et démonstration uniquement
 * (actif seulement si CMI_SIMULATOR="true" et mode test ; aucun débit réel).
 *  - modèle 3D_PAY : reçoit la carte saisie sur le site, la contrôle, puis
 *    affiche une étape 3D Secure (code à usage unique) ;
 *  - modèle 3D_PAY_HOSTING : deux boutons accepter / refuser.
 * Les données de carte ne sont ni enregistrées ni renvoyées : seuls les 4
 * derniers chiffres sont affichés.
 * Cartes de test : 4000 0000 0000 0002 → refusée ; toute autre carte valide → 3D Secure.
 */
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const DECLINED_TEST_CARD = "4000000000000002";

function page(title: string, body: string) {
  return new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>*{box-sizing:border-box}body{font-family:system-ui,-apple-system,sans-serif;background:#efeae2;color:#141210;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}
main{background:#fff;padding:28px;max-width:420px;width:100%}small{color:#8E3B2A;font-size:11px;letter-spacing:.14em}h1{font-weight:400;font-size:22px;margin:8px 0 4px}
p{font-size:14px;line-height:1.5;color:#55504a}dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;font-size:14px;margin:18px 0;padding:14px 0;border-top:1px solid #e5e0d8;border-bottom:1px solid #e5e0d8}dt{color:#8a847c}dd{margin:0;text-align:right}
label{font-size:12px;letter-spacing:.1em;text-transform:uppercase}input[type=text]{width:100%;font-size:22px;letter-spacing:.4em;text-align:center;padding:10px;border:1px solid #c9c2b6;margin:8px 0 4px}
button{width:100%;padding:14px;margin-top:12px;border:0;font-size:13px;letter-spacing:.14em;text-transform:uppercase;cursor:pointer}.ok{background:#141210;color:#fff}.ko{background:#efeae2;color:#141210}.err{color:#8E3B2A}</style></head>
<body><main><small>SIMULATEUR CMI — MODE TEST (AUCUN DÉBIT)</small>${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSimulator()) return new Response("Simulateur désactivé", { status: 404 });
  const form = Object.fromEntries([...(await request.formData()).entries()].map(([k, v]) => [k, String(v)]));

  // Séparer les champs carte (jamais renvoyés dans la page) du reste.
  const card = Object.fromEntries(CMI_CARD_FIELDS.map((k) => [k, form[k] ?? ""]));
  const signed = Object.fromEntries(
    Object.entries(form).filter(([k]) => !(CMI_CARD_FIELDS as readonly string[]).includes(k)),
  );
  const { HASH, ...rest } = signed;
  if (HASH !== cmiHash(rest, process.env.CMI_STORE_KEY ?? ""))
    return new Response("Signature invalide", { status: 400 });

  const hidden = (extra: Record<string, string> = {}) =>
    Object.entries({ ...signed, ...extra })
      .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
      .join("");
  const summary = (last4?: string) =>
    `<dl><dt>Marchand</dt><dd>${esc(new URL(signed.shopurl || "http://boutique").host)}</dd><dt>Montant</dt><dd>${esc(signed.amount ?? "")} MAD</dd><dt>Commande</dt><dd>${esc(signed.oid ?? "")}</dd>${last4 ? `<dt>Carte</dt><dd>•••• ${esc(last4)}</dd>` : ""}</dl>`;

  // --- Modèle 3D_PAY : carte saisie sur le site -----------------------------
  if (signed.storetype === "3D_PAY") {
    const pan = card.pan.replace(/\D/g, "");
    const month = Number(card.Ecom_Payment_Card_ExpDate_Month);
    const year = 2000 + Number(card.Ecom_Payment_Card_ExpDate_Year);
    const now = new Date();
    const expired = !month || new Date(year, month, 1) <= now;
    const invalid = !luhnValid(pan) || expired || !/^\d{3,4}$/.test(card.cv2);
    if (invalid || pan === DECLINED_TEST_CARD) {
      // refus immédiat par la banque (carte invalide ou carte de test refusée)
      return page(
        "Paiement refusé",
        `<h1>Paiement refusé</h1><p class="err">${invalid ? "Données de carte invalides." : "Transaction refusée par la banque émettrice."}</p>${summary(pan.slice(-4))}
<form method="post" action="/api/paiement/simulateur/resultat">${hidden()}<button class="ok" name="outcome" value="declined">Retour à la boutique</button></form>`,
      );
    }
    return page(
      "Vérification 3D Secure",
      `<h1>Vérification 3D Secure</h1><p>Pour sécuriser votre paiement, saisissez le code à usage unique envoyé par SMS par votre banque.</p>${summary(pan.slice(-4))}
<form method="post" action="/api/paiement/simulateur/resultat">${hidden()}<label for="otp">Code reçu par SMS</label><input id="otp" type="text" name="otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="••••••" required>
<p style="font-size:12px">Test : n'importe quel code à 6 chiffres est accepté, sauf 000000 (refus).</p>
<button class="ok" name="outcome" value="approved">Valider</button><button class="ko" name="outcome" value="declined" formnovalidate>Annuler le paiement</button></form>`,
    );
  }

  // --- Modèle 3D_PAY_HOSTING : page hébergée simulée -------------------------
  return page(
    "Simulateur CMI",
    `<h1>Paiement de ${esc(signed.amount ?? "")} MAD</h1><p>Ceci remplace la page sécurisée CMI (3D Secure) en test.</p>${summary()}
<form method="post" action="/api/paiement/simulateur/resultat">${hidden()}<button class="ok" name="outcome" value="approved">Simuler un paiement accepté</button><button class="ko" name="outcome" value="declined">Simuler un refus</button></form>`,
  );
}

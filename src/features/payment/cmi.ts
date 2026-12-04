import crypto from "node:crypto";

import type { CallbackResult, PaymentGateway, PaymentRequest, RedirectForm } from "@/features/payment/types";

/**
 * Passerelle CMI (Centre Monétique Interbancaire), deux modèles :
 *  - « 3D_PAY » : formulaire carte sur notre page de commande, envoyé par le
 *    navigateur DIRECTEMENT au CMI (jamais à notre serveur), puis 3D Secure ;
 *  - « 3D_PAY_HOSTING » : le client saisit sa carte sur la page hébergée du CMI.
 * Les champs carte ne font pas partie de la signature (inconnus du serveur).
 *
 * Signature « ver3 » : paramètres triés par nom (ordre naturel, insensible à la
 * casse), hors `hash` et `encoding` ; chaque valeur échappée (\ → \\, | → \|),
 * jointes par « | », suivies de la clé du magasin ; SHA-512 puis Base64.
 *
 * Transaction en pré-autorisation (PreAuth) : le débit n'est confirmé que si
 * notre callback répond « ACTION=POSTAUTH » (stock vérifié). En cas de refus,
 * la pré-autorisation n'est pas capturée et le client n'est pas débité.
 *
 * ⚠ À valider avec la documentation et les identifiants sandbox fournis par la banque.
 */
const CURRENCY_MAD = "504"; // ISO 4217 numérique

/** Champs conservés de la réponse (aucune donnée de carte, même masquée). */
const RAW_WHITELIST = [
  "oid",
  "amount",
  "currency",
  "Response",
  "ProcReturnCode",
  "ErrMsg",
  "TransId",
  "AuthCode",
  "HostRefNum",
  "mdStatus",
  "TRANID",
  "EXTRA.TRXDATE",
  "clientid",
  "TranType",
  "lang",
];

const escape = (v: string) => v.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");

export function cmiHash(params: Record<string, string>, storeKey: string): string {
  const keys = Object.keys(params)
    .filter((k) => !["hash", "encoding"].includes(k.toLowerCase()))
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base", numeric: true }));
  const plain = keys.map((k) => escape(String(params[k] ?? "").trim())).join("|") + "|" + escape(storeKey);
  return crypto.createHash("sha512").update(plain, "utf8").digest("base64");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function createCmiGateway(config: {
  clientId: string;
  storeKey: string;
  gatewayUrl: string;
  storeType: "3D_PAY" | "3D_PAY_HOSTING";
}): PaymentGateway {
  return {
    id: "CMI",

    createRedirect(req: PaymentRequest): RedirectForm {
      const fields: Record<string, string> = {
        clientid: config.clientId,
        amount: (req.amount / 100).toFixed(2),
        currency: CURRENCY_MAD,
        oid: req.reference,
        okUrl: req.okUrl,
        failUrl: req.failUrl,
        callbackUrl: req.callbackUrl,
        shopurl: req.shopUrl,
        TranType: "PreAuth",
        storetype: config.storeType,
        hashAlgorithm: "ver3",
        lang: "fr",
        rnd: crypto.randomBytes(10).toString("hex"),
        encoding: "UTF-8",
        AutoRedirect: "true",
        CallbackResponse: "true",
        BillToName: req.fullName.slice(0, 60),
        email: req.email,
        tel: req.phone ?? "",
        BillToStreet1: req.address.line1.slice(0, 60),
        BillToCity: req.address.city.slice(0, 40),
        BillToPostalCode: req.address.postalCode.slice(0, 15),
        BillToCountry: req.address.country,
      };
      fields.HASH = cmiHash(fields, config.storeKey);
      return { url: config.gatewayUrl, fields, collectsCard: config.storeType === "3D_PAY" };
    },

    parseCallback(params: Record<string, string>): CallbackResult {
      const received = params.HASH ?? params.hash ?? "";
      const valid = !!received && safeEqual(cmiHash(params, config.storeKey), received);
      const approved = valid && params.ProcReturnCode === "00" && params.Response === "Approved";
      const amount = Number(params.amount);
      const raw = Object.fromEntries(
        RAW_WHITELIST.filter((k) => k in params).map((k) => [k, String(params[k]).slice(0, 200)]),
      );
      return {
        valid,
        approved,
        reference: params.oid ?? "",
        transactionId: params.TransId || null,
        amount: Number.isFinite(amount) ? Math.round(amount * 100) : null,
        raw,
        errorMessage: approved ? null : params.ErrMsg || "Paiement refusé par la banque.",
      };
    },

    callbackResponse(outcome) {
      if (outcome === "accepted") return "ACTION=POSTAUTH";
      if (outcome === "refused") return "APPROVED"; // notification bien reçue, pas de capture
      return "FAILURE";
    },
  };
}

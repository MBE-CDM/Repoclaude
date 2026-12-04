/**
 * Outils carte bancaire, purs et sans dépendance (navigateur + serveur de test).
 * Les données de carte ne sont JAMAIS envoyées à notre serveur : elles sont
 * ajoutées au formulaire POST destiné au CMI au moment de la redirection.
 */

/** Champs carte du modèle CMI « 3D_PAY » (saisie sur le site marchand, POST direct vers CMI). */
export const CMI_CARD_FIELDS = [
  "pan",
  "Ecom_Payment_Card_ExpDate_Month",
  "Ecom_Payment_Card_ExpDate_Year",
  "cv2",
  "cardType",
] as const;

export type CardBrand = "visa" | "mastercard" | "autre";

export const digitsOnly = (v: string) => v.replace(/\D/g, "");

export function cardBrand(number: string): CardBrand {
  const n = digitsOnly(number);
  if (/^4/.test(n)) return "visa";
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(n)) return "mastercard";
  return "autre";
}

/** Clé de Luhn : détecte les fautes de frappe dans le numéro. */
export function luhnValid(number: string): boolean {
  const n = digitsOnly(number);
  if (n.length < 13 || n.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < n.length; i++) {
    let d = Number(n[n.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** « 4111111111111111 » → « 4111 1111 1111 1111 » */
export const formatCardNumber = (v: string) =>
  digitsOnly(v)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, "$1 ");

/** « 0828 » → « 08 / 28 » */
export function formatExpiry(v: string) {
  const d = digitsOnly(v).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
}

export type CardInput = { holder: string; number: string; expiry: string; cvc: string };
export type CardErrors = Partial<Record<keyof CardInput, string>>;

export function parseExpiry(expiry: string): { month: string; year: string } | null {
  const d = digitsOnly(expiry);
  if (d.length !== 4) return null;
  const month = Number(d.slice(0, 2));
  if (month < 1 || month > 12) return null;
  return { month: d.slice(0, 2), year: d.slice(2) };
}

export function validateCard(card: CardInput, now = new Date()): CardErrors {
  const errors: CardErrors = {};
  if (card.holder.trim().length < 3) errors.holder = "Indiquez le nom figurant sur la carte.";
  if (!luhnValid(card.number)) errors.number = "Numéro de carte invalide.";
  const exp = parseExpiry(card.expiry);
  if (!exp) errors.expiry = "Date invalide (MM / AA).";
  else {
    const end = new Date(2000 + Number(exp.year), Number(exp.month), 1); // 1er du mois suivant
    if (end <= now) errors.expiry = "Carte expirée.";
  }
  if (!/^\d{3,4}$/.test(card.cvc)) errors.cvc = "3 chiffres au dos de la carte.";
  return errors;
}

/** Champs à ajouter au formulaire envoyé au CMI. */
export function cmiCardFields(card: CardInput): Record<string, string> {
  const exp = parseExpiry(card.expiry)!;
  const brand = cardBrand(card.number);
  return {
    pan: digitsOnly(card.number),
    Ecom_Payment_Card_ExpDate_Month: exp.month,
    Ecom_Payment_Card_ExpDate_Year: exp.year,
    cv2: card.cvc,
    cardType: brand === "mastercard" ? "2" : "1", // 1 = Visa, 2 = Mastercard (convention CMI)
  };
}

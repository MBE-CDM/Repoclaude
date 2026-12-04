/**
 * Coordonnées de la boutique (modifiables par variables d'environnement).
 *   NEXT_PUBLIC_WHATSAPP_NUMBER : format international sans « + » ni espaces (ex. 212612345678)
 *   NEXT_PUBLIC_INSTAGRAM_URL   : lien du compte Instagram
 */
export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "MBE StylishDress";
export const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "212600000000").replace(/\D/g, "");
export const INSTAGRAM_URL = process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "https://www.instagram.com/";

/** « 212612345678 » → « +212 6 12 34 56 78 » */
export function formatWhatsapp(n = WHATSAPP_NUMBER): string {
  const m = /^212(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(n);
  return m ? `+212 ${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}` : `+${n}`;
}

export const whatsappLink = (text?: string) =>
  `https://wa.me/${WHATSAPP_NUMBER}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

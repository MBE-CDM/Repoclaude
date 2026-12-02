import "server-only";
import crypto from "node:crypto";

/**
 * Jeton d'accès aux pages de confirmation / échec d'une commande
 * (évite qu'un numéro de commande deviné expose l'adresse d'un client).
 */
export function orderToken(number: string): string {
  return crypto
    .createHmac("sha256", process.env.AUTH_SECRET ?? "dev")
    .update(`order:${number}`)
    .digest("base64url")
    .slice(0, 32);
}

export function verifyOrderToken(number: string, token: string | undefined): boolean {
  if (!token) return false;
  const a = Buffer.from(orderToken(number));
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

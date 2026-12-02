/**
 * Gestion des montants.
 * Tous les montants sont stockés en CENTIMES de MAD (entiers) et sont TTC.
 */

export const CURRENCY = "MAD";
export const VAT_RATE = 0.2; // TVA 20 %

const formatter = new Intl.NumberFormat("fr-MA", {
  style: "currency",
  currency: CURRENCY,
  minimumFractionDigits: 2,
});

/** 19900 => "199,00 MAD" */
export function formatPrice(cents: number): string {
  return formatter.format(cents / 100);
}

/** Convertit un montant saisi en MAD (ex. 199.9) en centimes (19990). */
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/** Part de TVA contenue dans un montant TTC (en centimes). */
export function vatFromTTC(ttcCents: number): number {
  return Math.round(ttcCents - ttcCents / (1 + VAT_RATE));
}

/** Pourcentage de réduction arrondi, pour le badge « -X % ». */
export function discountPercent(price: number, salePrice: number | null | undefined): number | null {
  if (!salePrice || salePrice >= price) return null;
  return Math.round(((price - salePrice) / price) * 100);
}

/** Prix effectivement payé (prix promo s'il est valide). */
export function effectivePrice(price: number, salePrice: number | null | undefined): number {
  return salePrice && salePrice < price ? salePrice : price;
}

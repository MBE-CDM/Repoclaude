import type { Promotion } from "@prisma/client";

/**
 * Calcul des montants du panier — UNIQUE source de vérité, utilisée par le
 * panier, le mini-panier et (étape 5) le checkout côté serveur.
 * Tous les montants en centimes MAD TTC.
 *
 * Règles :
 *  - remise % : arrondie au centime ; remise fixe : plafonnée au sous-total ;
 *  - livraison offerte dès N articles (freeShippingMinItems) et/ou si
 *    (sous-total - remise) ≥ seuil (freeShippingThreshold) — 0 désactive une règle ;
 *  - un code invalide n'est pas appliqué et renvoie un message clair.
 */
export type PricingLine = { unitPrice: number; quantity: number; available: boolean };
export type PricingSettings = {
  shippingFee: number;
  freeShippingThreshold: number;
  freeShippingMinItems?: number;
};

export type Totals = {
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  /** Reste à dépenser pour la livraison offerte (0 si atteinte ou règle désactivée). */
  remainingForFreeShipping: number;
  /** Articles manquants pour la livraison offerte (0 si atteinte ou règle désactivée). */
  remainingItemsForFreeShipping: number;
  promoError: string | null;
};

export function promotionError(promo: Promotion, subtotal: number, now = new Date()): string | null {
  if (!promo.active) return "Ce code promo n'est plus valable.";
  if (now < promo.startsAt) return "Ce code promo n'est pas encore actif.";
  if (now > promo.endsAt) return "Ce code promo a expiré.";
  if (promo.maxUses !== null && promo.usedCount >= promo.maxUses)
    return "Ce code promo a atteint sa limite d'utilisation.";
  if (promo.minAmount !== null && subtotal < promo.minAmount) {
    const min = (promo.minAmount / 100).toLocaleString("fr-MA", { minimumFractionDigits: 2 });
    return `Ce code est valable dès ${min} MAD d'achat.`;
  }
  return null;
}

export function computeTotals(
  lines: PricingLine[],
  promo: Promotion | null,
  settings: PricingSettings,
  now = new Date(),
): Totals {
  const subtotal = lines.filter((l) => l.available).reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  let discount = 0;
  let promoError: string | null = null;
  if (promo && subtotal > 0) {
    promoError = promotionError(promo, subtotal, now);
    if (!promoError) {
      discount =
        promo.type === "POURCENTAGE"
          ? Math.round((subtotal * promo.value) / 100)
          : Math.min(promo.value, subtotal);
    }
  }
  const afterDiscount = subtotal - discount;
  const itemCount = lines.filter((l) => l.available).reduce((s, l) => s + l.quantity, 0);
  const minItems = settings.freeShippingMinItems ?? 0;
  const threshold = settings.freeShippingThreshold;
  const freeByItems = minItems > 0 && itemCount >= minItems;
  const freeByAmount = threshold > 0 && afterDiscount >= threshold;
  const free = freeByItems || freeByAmount;
  const shippingFee = subtotal === 0 || free ? 0 : settings.shippingFee;
  return {
    subtotal,
    discount,
    shippingFee,
    total: afterDiscount + shippingFee,
    remainingForFreeShipping: subtotal === 0 || free || threshold <= 0 ? 0 : threshold - afterDiscount,
    remainingItemsForFreeShipping: subtotal === 0 || free || minItems <= 0 ? 0 : minItems - itemCount,
    promoError,
  };
}

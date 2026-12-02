import type { Promotion } from "@prisma/client";

import { formatPrice } from "@/lib/money";

export type PromotionState = "active" | "planned" | "expired" | "exhausted" | "disabled";

export const PROMOTION_STATE_LABEL: Record<PromotionState, string> = {
  active: "Active",
  planned: "Programmée",
  expired: "Expirée",
  exhausted: "Épuisée",
  disabled: "Désactivée",
};

/** État effectif d'un code promo à un instant donné. */
export function promotionState(p: Promotion, now = new Date()): PromotionState {
  if (!p.active) return "disabled";
  if (p.maxUses !== null && p.usedCount >= p.maxUses) return "exhausted";
  if (now < p.startsAt) return "planned";
  if (now > p.endsAt) return "expired";
  return "active";
}

/** « -10 % » ou « -50,00 MAD » */
export function promotionValueLabel(p: Pick<Promotion, "type" | "value">): string {
  return p.type === "POURCENTAGE" ? `-${p.value} %` : `-${formatPrice(p.value)}`;
}

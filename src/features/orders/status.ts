import type { OrderStatus, PaymentMethod } from "@prisma/client";

/** Libellés, couleurs de badge et transitions autorisées des statuts de commande. */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  EN_ATTENTE: "En attente",
  PAYEE: "Payée",
  EXPEDIEE: "Expédiée",
  LIVREE: "Livrée",
  ANNULEE: "Annulée",
  REMBOURSEE: "Remboursée",
};

export const ORDER_STATUS_BADGE: Record<
  OrderStatus,
  "warning" | "default" | "outline" | "success" | "muted" | "danger"
> = {
  EN_ATTENTE: "warning",
  PAYEE: "default",
  EXPEDIEE: "outline",
  LIVREE: "success",
  ANNULEE: "muted",
  REMBOURSEE: "danger",
};

/**
 * Transitions manuelles possibles depuis le back-office.
 * (EN_ATTENTE → PAYEE est normalement fait par le callback CMI ; on l'autorise
 * pour un paiement reçu hors ligne, ex. virement.)
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  EN_ATTENTE: ["PAYEE", "ANNULEE"],
  PAYEE: ["EXPEDIEE", "ANNULEE", "REMBOURSEE"],
  EXPEDIEE: ["LIVREE", "REMBOURSEE"],
  LIVREE: ["REMBOURSEE"],
  ANNULEE: [],
  REMBOURSEE: [],
};

/** Statuts comptés dans le chiffre d'affaires. */
export const REVENUE_STATUSES: OrderStatus[] = ["PAYEE", "EXPEDIEE", "LIVREE"];

/**
 * Paiement à la livraison : la commande est confirmée « En attente » (non payée),
 * expédiée, puis payée en espèces à la livraison (passage à « Livrée »).
 * Un colis refusé à la porte peut être annulé (remise en stock).
 */
export const COD_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  EN_ATTENTE: ["EXPEDIEE", "ANNULEE"],
  PAYEE: ["EXPEDIEE", "ANNULEE", "REMBOURSEE"],
  EXPEDIEE: ["LIVREE", "ANNULEE"],
  LIVREE: ["REMBOURSEE"],
  ANNULEE: [],
  REMBOURSEE: [],
};

export function transitionsFor(status: OrderStatus, method: PaymentMethod): OrderStatus[] {
  return (method === "LIVRAISON" ? COD_TRANSITIONS : ORDER_TRANSITIONS)[status];
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CARTE: "Carte bancaire (CMI)",
  LIVRAISON: "Paiement à la livraison",
};

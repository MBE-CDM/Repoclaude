import "server-only";
import type { Order } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getGateway, siteUrl } from "@/features/payment";
import type { RedirectForm } from "@/features/payment/types";
import { orderToken } from "@/features/checkout/token";

/**
 * Démarre une tentative de paiement pour une commande EN_ATTENTE :
 * enregistre un Payment (référence unique = numéro-tentative) et renvoie
 * le formulaire à soumettre vers la page de paiement hébergée.
 */
export async function startPayment(order: Order): Promise<RedirectForm> {
  const gateway = getGateway();
  const attempt = (await prisma.payment.count({ where: { orderId: order.id } })) + 1;
  const reference = `${order.number}-${attempt}`;
  await prisma.payment.create({
    data: { orderId: order.id, gateway: gateway.id, reference, amount: order.total, status: "EN_ATTENTE" },
  });
  const base = siteUrl();
  const t = orderToken(order.number);
  const query = `n=${encodeURIComponent(order.number)}&t=${t}`;
  return gateway.createRedirect({
    reference,
    amount: order.total,
    email: order.email,
    phone: order.phone,
    fullName: order.shippingFullName,
    address: {
      line1: order.shippingLine1,
      city: order.shippingCity,
      postalCode: order.shippingPostalCode,
      country: order.shippingCountry,
    },
    okUrl: `${base}/api/paiement/retour?statut=ok&${query}`,
    failUrl: `${base}/api/paiement/retour?statut=echec&${query}`,
    callbackUrl: `${base}/api/paiement/cmi/callback`,
    shopUrl: base,
  });
}

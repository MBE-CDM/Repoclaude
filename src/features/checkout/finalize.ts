import "server-only";

import { prisma } from "@/lib/prisma";
import { getGateway } from "@/features/payment";
import { sendOrderPaidEmails } from "@/features/checkout/emails";

class OutOfStock extends Error {}

/**
 * Traitement du callback serveur-à-serveur de la banque. IDEMPOTENT :
 * la banque peut renvoyer la même notification plusieurs fois.
 *  - signature invalide → FAILURE, rien n'est modifié ;
 *  - paiement refusé → Payment ECHOUE (le client peut réessayer) ;
 *  - paiement accepté → dans une transaction : Order EN_ATTENTE→PAYEE (une seule
 *    fois), décrément conditionnel du stock, Payment REUSSI, utilisation du code
 *    promo, panier vidé ; si le stock manque, la commande est annulée et la
 *    pré-autorisation n'est pas capturée (le client n'est pas débité).
 */
export async function handlePaymentCallback(params: Record<string, string>): Promise<string> {
  const gateway = getGateway();
  const result = gateway.parseCallback(params);
  if (!result.valid) {
    console.warn("[paiement] callback avec signature invalide", { reference: result.reference });
    return gateway.callbackResponse("invalid");
  }

  const payment = await prisma.payment.findUnique({
    where: { reference: result.reference },
    include: { order: true },
  });
  if (!payment) return gateway.callbackResponse("invalid");
  const order = payment.order;

  if (!result.approved) {
    if (payment.status === "EN_ATTENTE") {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: "ECHOUE", transactionId: result.transactionId, rawResponse: result.raw },
      });
    }
    return gateway.callbackResponse("refused");
  }

  // Montant notifié = montant de la commande (sinon : tentative de fraude ou erreur)
  if (result.amount !== order.total) {
    console.error("[paiement] montant incohérent", {
      reference: result.reference,
      attendu: order.total,
      recu: result.amount,
    });
    return gateway.callbackResponse("invalid");
  }

  // Notification déjà traitée : même réponse, aucun effet
  if (payment.status === "REUSSI")
    return gateway.callbackResponse(order.status === "ANNULEE" ? "invalid" : "accepted");
  if (order.status !== "EN_ATTENTE")
    return gateway.callbackResponse(order.status === "PAYEE" ? "accepted" : "invalid");

  const now = new Date();
  try {
    const paid = await prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({
        where: { id: order.id, status: "EN_ATTENTE" },
        data: { status: "PAYEE", paidAt: now, stockDecrementedAt: now },
      });
      if (moved.count === 0) return false; // traitée en parallèle par un autre appel

      const items = await tx.orderItem.findMany({ where: { orderId: order.id } });
      for (const it of items) {
        const dec = await tx.productVariant.updateMany({
          where: { id: it.variantId, stock: { gte: it.quantity } },
          data: { stock: { decrement: it.quantity } },
        });
        if (dec.count === 0) throw new OutOfStock(it.productName);
      }
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "REUSSI", transactionId: result.transactionId, rawResponse: result.raw },
      });
      if (order.promotionId) {
        await tx.promotion.update({
          where: { id: order.promotionId },
          data: { usedCount: { increment: 1 } },
        });
      }
      if (order.cartId) {
        await tx.cartItem.deleteMany({ where: { cartId: order.cartId } });
        await tx.cart.updateMany({ where: { id: order.cartId }, data: { promotionId: null } });
      }
      return true;
    });
    if (!paid) {
      const fresh = await prisma.order.findUnique({ where: { id: order.id } });
      return gateway.callbackResponse(fresh?.status === "PAYEE" ? "accepted" : "invalid");
    }
  } catch (e) {
    if (!(e instanceof OutOfStock)) throw e;
    await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id },
        data: {
          status: "ANNULEE",
          adminNote: `Annulée automatiquement : rupture de stock (${e.message}) au moment du paiement. Pré-autorisation non capturée.`,
        },
      }),
      prisma.payment.update({
        where: { id: payment.id },
        data: { status: "ECHOUE", transactionId: result.transactionId, rawResponse: result.raw },
      }),
    ]);
    return gateway.callbackResponse("invalid");
  }

  const full = await prisma.order.findUnique({ where: { id: order.id }, include: { items: true } });
  if (full) await sendOrderPaidEmails(full).catch((e) => console.error("[email] confirmation", e));
  return gateway.callbackResponse("accepted");
}

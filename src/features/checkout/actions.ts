"use server";

import crypto from "node:crypto";
import { headers } from "next/headers";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/guards";
import { isRateLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { getClientIp } from "@/lib/security/request";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import { findCurrentCart, toCartView } from "@/features/cart/server";
import { checkoutSchema, type CheckoutInput } from "@/features/checkout/schemas";
import { startPayment } from "@/features/checkout/payment";
import { verifyOrderToken } from "@/features/checkout/token";
import type { RedirectForm } from "@/features/payment/types";
import { getSettings } from "@/features/settings/queries";
import { orderToken } from "@/features/checkout/token";
import { sendOrderPaidEmails } from "@/features/checkout/emails";

/** Suite de la commande : redirection vers la banque (carte) ou vers la confirmation (livraison). */
export type PlaceOrderResult = { kind: "gateway"; form: RedirectForm } | { kind: "redirect"; url: string };

function newOrderNumber() {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `CMD-${d}-${crypto.randomBytes(4).toString("hex").toUpperCase().slice(0, 6)}`;
}

/**
 * Validation de la commande :
 *  1. revalidation des champs (Zod) ;
 *  2. relecture du panier en base, revérification du stock et recalcul des
 *     totaux côté serveur (jamais de montant venant du navigateur) ;
 *  3. création de la commande EN_ATTENTE (prix figés) ;
 *  4. renvoi du formulaire de redirection vers la page de paiement CMI.
 */
export async function placeOrderAction(input: CheckoutInput): Promise<ActionResult<PlaceOrderResult>> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;

  const rule = [{ key: `checkout:ip:${getClientIp(headers())}`, max: 15, windowMs: 10 * 60_000 }];
  if (await isRateLimited(rule))
    return { ok: false, message: "Trop de tentatives. Patientez quelques minutes." };
  await recordAttempt(rule, false);

  const settings = await getSettings();
  if (data.paymentMethod === "LIVRAISON" && !settings.cashOnDelivery) {
    return { ok: false, message: "Le paiement à la livraison n'est pas disponible pour le moment." };
  }

  const cart = await findCurrentCart();
  const view = await toCartView(cart);
  if (!cart || view.lines.length === 0) return { ok: false, message: "Votre panier est vide." };
  const blocked = view.lines.filter((l) => !l.available || l.quantity > l.stock);
  if (blocked.length) {
    return {
      ok: false,
      message: `Stock modifié : ${blocked.map((l) => `${l.name} (${l.color} ${l.size})`).join(", ")}. Vérifiez votre panier.`,
    };
  }
  if (cart.promotion && view.promoError)
    return { ok: false, message: `Code ${cart.promotion.code} : ${view.promoError}` };

  const user = await getCurrentUser();
  let order;
  for (let i = 0; i < 3; i++) {
    try {
      order = await prisma.order.create({
        data: {
          number: newOrderNumber(),
          userId: user?.role === "CLIENT" ? user.id : null,
          email: data.email,
          phone: data.phone,
          shippingFullName: data.fullName,
          shippingLine1: data.line1,
          shippingLine2: data.line2,
          shippingCity: data.city,
          shippingPostalCode: data.postalCode,
          shippingCountry: data.country,
          subtotal: view.subtotal,
          discount: view.discount,
          shippingFee: view.shippingFee,
          total: view.total,
          promotionId: view.discount > 0 ? cart.promotionId : null,
          promoCode: view.discount > 0 ? view.promoCode : null,
          cartId: cart.id,
          paymentMethod: data.paymentMethod,
          giftPackaging: data.giftPackaging,
          items: {
            create: view.lines.map((l) => ({
              variantId: l.variantId,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              productName: l.name,
              size: l.size as never,
              color: l.color,
              sku: cart.items.find((it) => it.variantId === l.variantId)!.variant.sku,
            })),
          },
        },
      });
      break;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  if (!order) return { ok: false, message: "Impossible de créer la commande. Réessayez." };

  // Adresse enregistrée dans le compte (si demandé)
  if (user?.role === "CLIENT" && data.saveAddress) {
    const exists = await prisma.address.findFirst({
      where: { userId: user.id, line1: data.line1, city: data.city },
    });
    if (!exists) {
      const count = await prisma.address.count({ where: { userId: user.id } });
      await prisma.address.create({
        data: {
          userId: user.id,
          fullName: data.fullName,
          phone: data.phone,
          line1: data.line1,
          line2: data.line2,
          city: data.city,
          postalCode: data.postalCode,
          country: data.country,
          isDefault: count === 0,
        },
      });
    }
  }

  // --- Paiement à la livraison : commande confirmée tout de suite -----------
  if (data.paymentMethod === "LIVRAISON") {
    const confirmed = await confirmCashOnDeliveryOrder(order.id);
    if (!confirmed.ok) return { ok: false, message: confirmed.message };
    const full = await prisma.order.findUnique({ where: { id: order.id }, include: { items: true } });
    if (full) await sendOrderPaidEmails(full).catch((e) => console.error("[email] confirmation", e));
    return {
      ok: true,
      data: {
        kind: "redirect",
        url: `/commande/confirmation?n=${encodeURIComponent(order.number)}&t=${orderToken(order.number)}`,
      },
    };
  }

  return { ok: true, data: { kind: "gateway", form: await startPayment(order) } };
}

/**
 * Commande « paiement à la livraison » : réserve le stock (décrément conditionnel,
 * jamais négatif), compte l'usage du code promo et vide le panier — en une transaction.
 * La commande reste « En attente » (non payée) jusqu'à la livraison.
 */
async function confirmCashOnDeliveryOrder(orderId: string): Promise<{ ok: boolean; message?: string }> {
  class OutOfStock extends Error {}
  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
      for (const it of order.items) {
        const dec = await tx.productVariant.updateMany({
          where: { id: it.variantId, stock: { gte: it.quantity } },
          data: { stock: { decrement: it.quantity } },
        });
        if (dec.count === 0) throw new OutOfStock(it.productName);
      }
      await tx.order.update({ where: { id: orderId }, data: { stockDecrementedAt: new Date() } });
      if (order.promotionId)
        await tx.promotion.update({
          where: { id: order.promotionId },
          data: { usedCount: { increment: 1 } },
        });
      if (order.cartId) {
        await tx.cartItem.deleteMany({ where: { cartId: order.cartId } });
        await tx.cart.updateMany({ where: { id: order.cartId }, data: { promotionId: null } });
      }
    });
    return { ok: true };
  } catch (e) {
    if (!(e instanceof OutOfStock)) throw e;
    await prisma.order.update({
      where: { id: orderId },
      data: { status: "ANNULEE", adminNote: `Rupture au moment de la commande : ${e.message}` },
    });
    return { ok: false, message: `« ${e.message} » vient d'être épuisé. Vérifiez votre panier.` };
  }
}

/** Nouvelle tentative de paiement (page d'échec). */
export async function retryPaymentAction(number: string, token: string): Promise<ActionResult<RedirectForm>> {
  if (!verifyOrderToken(number, token)) return { ok: false, message: "Lien invalide." };
  const order = await prisma.order.findUnique({
    where: { number },
    include: { items: { include: { variant: true } } },
  });
  if (!order) return { ok: false, message: "Commande introuvable." };
  if (order.status !== "EN_ATTENTE")
    return { ok: false, message: "Cette commande n'est plus en attente de paiement." };
  const missing = order.items.filter((i) => i.variant.stock < i.quantity);
  if (missing.length)
    return {
      ok: false,
      message: `Article(s) épuisé(s) entre-temps : ${missing.map((i) => i.productName).join(", ")}.`,
    };
  return { ok: true, data: await startPayment(order) };
}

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
export async function placeOrderAction(input: CheckoutInput): Promise<ActionResult<RedirectForm>> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;

  const rule = [{ key: `checkout:ip:${getClientIp(headers())}`, max: 15, windowMs: 10 * 60_000 }];
  if (await isRateLimited(rule))
    return { ok: false, message: "Trop de tentatives. Patientez quelques minutes." };
  await recordAttempt(rule, false);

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

  return { ok: true, data: await startPayment(order) };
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

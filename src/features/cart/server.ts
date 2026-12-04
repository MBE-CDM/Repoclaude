import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { type Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/guards";
import { effectivePrice } from "@/lib/money";
import { getSettings } from "@/features/settings/queries";
import { computeTotals } from "@/features/cart/pricing";
import { EMPTY_CART, MAX_QTY_PER_LINE, type CartView } from "@/features/cart/types";

/**
 * Panier persistant :
 *  - visiteur : identifié par un cookie httpOnly aléatoire (`cart_session`) ;
 *  - client connecté : rattaché à son compte (Cart.userId) ;
 *  - à la connexion, le panier invité est fusionné dans le panier du compte.
 */
export const CART_COOKIE = "cart_session";
const COOKIE_MAX_AGE = 60 * 24 * 3600; // 60 jours

const cartInclude = {
  promotion: true,
  items: {
    orderBy: { createdAt: "asc" },
    include: {
      variant: {
        include: {
          product: { include: { images: { orderBy: { position: "asc" }, take: 6 } } },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

type CartWithItems = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

/** Fusionne le panier invité (cookie) dans celui du compte. */
async function mergeGuestCart(userId: string, sessionId: string) {
  const guest = await prisma.cart.findUnique({ where: { sessionId }, include: { items: true } });
  if (!guest || guest.userId) return;
  const userCart = await prisma.cart.upsert({ where: { userId }, create: { userId }, update: {} });
  await prisma.$transaction(async (tx) => {
    for (const item of guest.items) {
      const existing = await tx.cartItem.findUnique({
        where: { cartId_variantId: { cartId: userCart.id, variantId: item.variantId } },
      });
      if (existing) {
        await tx.cartItem.update({
          where: { id: existing.id },
          data: { quantity: Math.min(MAX_QTY_PER_LINE, existing.quantity + item.quantity) },
        });
      } else {
        await tx.cartItem.create({
          data: { cartId: userCart.id, variantId: item.variantId, quantity: item.quantity },
        });
      }
    }
    if (guest.promotionId && !userCart.promotionId) {
      await tx.cart.update({ where: { id: userCart.id }, data: { promotionId: guest.promotionId } });
    }
    await tx.cart.delete({ where: { id: guest.id } });
  });
}

/** Lecture du panier courant (sans création). Utilisable dans les composants serveur. */
export async function findCurrentCart(): Promise<CartWithItems | null> {
  const user = await getCurrentUser();
  const sessionId = cookies().get(CART_COOKIE)?.value;
  if (user) {
    if (sessionId) await mergeGuestCart(user.id, sessionId);
    return prisma.cart.findUnique({ where: { userId: user.id }, include: cartInclude });
  }
  if (!sessionId) return null;
  return prisma.cart.findUnique({ where: { sessionId }, include: cartInclude });
}

/**
 * Panier courant, créé si besoin (à n'appeler que depuis une Server Action
 * ou un Route Handler, car le cookie peut devoir être posé).
 */
export async function getOrCreateCart(): Promise<{ id: string }> {
  const existing = await findCurrentCart();
  if (existing) return existing;
  const user = await getCurrentUser();
  if (user)
    return prisma.cart.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} });

  const sessionId = crypto.randomBytes(24).toString("base64url");
  cookies().set(CART_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return prisma.cart.create({ data: { sessionId } });
}

/** Construit la vue du panier (prix et stock actuels, totaux recalculés). */
export async function toCartView(cart: CartWithItems | null): Promise<CartView> {
  const settings = await getSettings();
  if (!cart) {
    return {
      ...EMPTY_CART,
      freeShippingThreshold: settings.freeShippingThreshold,
      freeShippingMinItems: settings.freeShippingMinItems,
    };
  }

  const lines = cart.items.map((item) => {
    const { variant } = item;
    const product = variant.product;
    const sellable = product.active && !product.deletedAt;
    const available = sellable && variant.stock > 0;
    let issue: string | null = null;
    if (!sellable) issue = "Cet article n'est plus disponible.";
    else if (variant.stock === 0) issue = "Épuisé dans cette taille.";
    else if (item.quantity > variant.stock) issue = `Plus que ${variant.stock} en stock : quantité ajustée.`;
    else if (variant.stock <= 3) issue = `Plus que ${variant.stock} en stock.`;
    // Image correspondant à la couleur si possible (texte alternatif), sinon la première
    const image =
      product.images.find((i) => i.alt?.toLowerCase().includes(variant.color.toLowerCase()))?.url ??
      product.images[0]?.url ??
      null;
    return {
      id: item.id,
      variantId: variant.id,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      image,
      size: variant.size,
      color: variant.color,
      colorHex: variant.colorHex,
      unitPrice: effectivePrice(product.price, product.salePrice),
      originalPrice: product.price,
      quantity: available ? Math.min(item.quantity, variant.stock) : item.quantity,
      stock: variant.stock,
      available,
      issue,
    };
  });

  const totals = computeTotals(lines, cart.promotion, settings);
  return {
    lines,
    count: lines.filter((l) => l.available).reduce((s, l) => s + l.quantity, 0),
    promoCode: cart.promotion?.code ?? null,
    ...totals,
    freeShippingThreshold: settings.freeShippingThreshold,
    freeShippingMinItems: settings.freeShippingMinItems,
  };
}

export async function getCartView(): Promise<CartView> {
  return toCartView(await findCurrentCart());
}

export async function getCartViewById(cartId: string): Promise<CartView> {
  return toCartView(await prisma.cart.findUnique({ where: { id: cartId }, include: cartInclude }));
}

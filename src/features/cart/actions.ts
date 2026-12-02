"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getOrCreateCart, getCartView, getCartViewById, findCurrentCart } from "@/features/cart/server";
import { MAX_QTY_PER_LINE, type CartView } from "@/features/cart/types";

/**
 * Actions du panier. Chaque action renvoie le panier à jour (prix, stock et
 * totaux recalculés côté serveur) : l'interface ne calcule jamais rien.
 */
export type CartActionResult = { ok: boolean; message?: string; cart: CartView };

const idSchema = z.string().min(1).max(40);

export async function addToCartAction(variantId: string, quantity = 1): Promise<CartActionResult> {
  const parsedId = idSchema.safeParse(variantId);
  const qty = z.number().int().min(1).max(MAX_QTY_PER_LINE).safeParse(quantity);
  if (!parsedId.success || !qty.success)
    return { ok: false, message: "Requête invalide.", cart: await getCartView() };

  const variant = await prisma.productVariant.findUnique({
    where: { id: parsedId.data },
    include: { product: { select: { active: true, deletedAt: true } } },
  });
  if (!variant || !variant.product.active || variant.product.deletedAt) {
    return { ok: false, message: "Cet article n'est plus disponible.", cart: await getCartView() };
  }
  if (variant.stock === 0)
    return { ok: false, message: "Cette taille est épuisée.", cart: await getCartView() };

  const cart = await getOrCreateCart();
  const existing = await prisma.cartItem.findUnique({
    where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
  });
  const wanted = (existing?.quantity ?? 0) + qty.data;
  const allowed = Math.min(wanted, variant.stock, MAX_QTY_PER_LINE);
  if (existing && allowed === existing.quantity) {
    return {
      ok: false,
      message:
        allowed >= MAX_QTY_PER_LINE
          ? `Maximum ${MAX_QTY_PER_LINE} par article.`
          : `Plus que ${variant.stock} en stock : déjà dans votre panier.`,
      cart: await getCartViewById(cart.id),
    };
  }
  await prisma.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId: variant.id } },
    create: { cartId: cart.id, variantId: variant.id, quantity: allowed },
    update: { quantity: allowed },
  });
  revalidatePath("/panier");
  return {
    ok: true,
    message: allowed < wanted ? `Quantité limitée à ${allowed} (stock disponible).` : "Ajouté au panier.",
    cart: await getCartViewById(cart.id),
  };
}

export async function updateCartItemAction(itemId: string, quantity: number): Promise<CartActionResult> {
  const cart = await findCurrentCart();
  const item = cart?.items.find((i) => i.id === itemId);
  if (!cart || !item) return { ok: false, message: "Article introuvable.", cart: await getCartView() };
  const q = Math.floor(Number(quantity));
  if (!Number.isFinite(q) || q < 0)
    return { ok: false, message: "Quantité invalide.", cart: await getCartViewById(cart.id) };

  if (q === 0) {
    await prisma.cartItem.delete({ where: { id: item.id } });
  } else {
    const allowed = Math.min(q, item.variant.stock, MAX_QTY_PER_LINE);
    if (allowed <= 0)
      return { ok: false, message: "Cet article est épuisé.", cart: await getCartViewById(cart.id) };
    await prisma.cartItem.update({ where: { id: item.id }, data: { quantity: allowed } });
    if (allowed < q) {
      revalidatePath("/panier");
      return {
        ok: false,
        message: `Plus que ${allowed} disponible(s).`,
        cart: await getCartViewById(cart.id),
      };
    }
  }
  revalidatePath("/panier");
  return { ok: true, cart: await getCartViewById(cart.id) };
}

export async function removeCartItemAction(itemId: string): Promise<CartActionResult> {
  return updateCartItemAction(itemId, 0);
}

export async function applyPromoCodeAction(code: string): Promise<CartActionResult> {
  const cart = await findCurrentCart();
  if (!cart) return { ok: false, message: "Votre panier est vide.", cart: await getCartView() };
  const normalized = String(code ?? "")
    .trim()
    .toUpperCase()
    .slice(0, 30);
  if (!normalized)
    return { ok: false, message: "Saisissez un code promo.", cart: await getCartViewById(cart.id) };

  const promo = await prisma.promotion.findUnique({ where: { code: normalized } });
  if (!promo)
    return { ok: false, message: "Ce code promo n'existe pas.", cart: await getCartViewById(cart.id) };

  await prisma.cart.update({ where: { id: cart.id }, data: { promotionId: promo.id } });
  const view = await getCartViewById(cart.id);
  if (view.promoError) {
    // Code non applicable : on ne le garde pas
    await prisma.cart.update({ where: { id: cart.id }, data: { promotionId: null } });
    return { ok: false, message: view.promoError, cart: await getCartViewById(cart.id) };
  }
  revalidatePath("/panier");
  return { ok: true, message: `Code ${promo.code} appliqué.`, cart: view };
}

export async function removePromoCodeAction(): Promise<CartActionResult> {
  const cart = await findCurrentCart();
  if (!cart) return { ok: true, cart: await getCartView() };
  await prisma.cart.update({ where: { id: cart.id }, data: { promotionId: null } });
  revalidatePath("/panier");
  return { ok: true, message: "Code promo retiré.", cart: await getCartViewById(cart.id) };
}

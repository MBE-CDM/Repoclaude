"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth/guards";
import { fail, fromZodError, ok, type ActionResult } from "@/lib/action-result";
import { slugify } from "@/lib/slug";
import { SafeFetchError, safeFetchBuffer } from "@/lib/security/safe-fetch";
import {
  deleteStoredImage,
  ImageError,
  MAX_IMAGE_BYTES,
  processAndStoreImage,
} from "@/features/products/images";
import { productSchema, type ProductInput } from "@/features/products/schemas";

/** Rafraîchit le back-office et les pages publiques concernées. */
function revalidateCatalog(slug?: string) {
  revalidatePath("/admin/produits");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  if (slug) revalidatePath(`/produit/${slug}`);
}

// -----------------------------------------------------------------------------
// Images
// -----------------------------------------------------------------------------

/** Envoi d'une ou plusieurs images (glisser-déposer / sélection de fichiers). */
export async function uploadProductImagesAction(
  formData: FormData,
): Promise<ActionResult<{ url: string }[]>> {
  await requireStaff("products:manage");
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return fail("Aucun fichier reçu.");
  if (files.length > 12) return fail("12 images maximum par envoi.");

  const uploaded: { url: string }[] = [];
  const errors: string[] = [];
  for (const file of files) {
    if (file.size > MAX_IMAGE_BYTES) {
      errors.push(`${file.name} : trop volumineux (10 Mo max.)`);
      continue;
    }
    try {
      uploaded.push({ url: await processAndStoreImage(Buffer.from(await file.arrayBuffer())) });
    } catch (e) {
      errors.push(`${file.name} : ${e instanceof ImageError ? e.message : "erreur de traitement"}`);
      if (!(e instanceof ImageError)) console.error("[upload]", e);
    }
  }
  if (uploaded.length === 0) return { ok: false, message: errors.join(" · ") };
  return {
    ok: true,
    message: errors.length
      ? `${uploaded.length} image(s) ajoutée(s). Ignorées : ${errors.join(" · ")}`
      : `${uploaded.length} image(s) ajoutée(s).`,
    data: uploaded,
  };
}

/** Import d'une image à partir du lien d'un fournisseur (copie sur notre stockage). */
export async function importProductImageAction(url: string): Promise<ActionResult<{ url: string }>> {
  await requireStaff("products:manage");
  if (typeof url !== "string" || url.length > 2000) return fail("Lien invalide.");
  try {
    const { buffer } = await safeFetchBuffer(url.trim(), { maxBytes: MAX_IMAGE_BYTES });
    return ok("Image importée.", { url: await processAndStoreImage(buffer) });
  } catch (e) {
    if (e instanceof SafeFetchError || e instanceof ImageError) return fail(e.message);
    console.error("[import]", e);
    return fail("Import impossible. Vérifiez le lien ou téléchargez l'image puis envoyez-la.");
  }
}

// -----------------------------------------------------------------------------
// Création / modification
// -----------------------------------------------------------------------------

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = base || "produit";
  for (let i = 1; ; i++) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    const existing = await prisma.product.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === excludeId) return candidate;
  }
}

export async function saveProductAction(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  await requireStaff("products:manage");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const p = parsed.data;

  const category = await prisma.category.findUnique({ where: { id: p.categoryId }, select: { id: true } });
  if (!category)
    return {
      ok: false,
      message: "Catégorie introuvable.",
      fieldErrors: { categoryId: ["Catégorie introuvable."] },
    };

  const slug = await uniqueSlug(slugify(p.slug || p.name), p.id);
  const data = {
    name: p.name,
    slug,
    description: p.description,
    price: p.price,
    salePrice: p.salePrice,
    categoryId: p.categoryId,
    active: p.active,
    featured: p.featured,
  };
  const images = p.images.map((img, position) => ({ url: img.url, alt: img.alt || `${p.name}`, position }));

  try {
    // ---- Création ----------------------------------------------------------
    if (!p.id) {
      const created = await prisma.product.create({
        data: {
          ...data,
          images: { create: images },
          variants: {
            create: p.variants.map(({ id: _id, ...v }) => ({ ...v, colorHex: v.colorHex ?? null })),
          },
        },
      });
      revalidateCatalog(slug);
      return ok("Produit créé.", { id: created.id });
    }

    // ---- Modification ------------------------------------------------------
    const existing = await prisma.product.findUnique({
      where: { id: p.id },
      include: { images: true, variants: { include: { _count: { select: { orderItems: true } } } } },
    });
    if (!existing || existing.deletedAt) return fail("Produit introuvable.");

    const keptIds = new Set(p.variants.flatMap((v) => (v.id ? [v.id] : [])));
    const removed = existing.variants.filter((v) => !keptIds.has(v.id));
    const blocked = removed.filter((v) => v._count.orderItems > 0);
    if (blocked.length) {
      return fail(
        `Impossible de supprimer une variante déjà commandée (${blocked.map((v) => `${v.color} ${v.size}`).join(", ")}). Mettez plutôt son stock à 0.`,
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id: p.id }, data });
      // Images : on remplace la liste (ordre = position)
      await tx.productImage.deleteMany({ where: { productId: p.id } });
      if (images.length)
        await tx.productImage.createMany({ data: images.map((i) => ({ ...i, productId: p.id! })) });
      // Variantes : suppression des retirées, puis mise à jour / création.
      // SKU temporaires d'abord pour permettre l'échange de SKU entre variantes.
      if (removed.length)
        await tx.productVariant.deleteMany({ where: { id: { in: removed.map((v) => v.id) } } });
      const existingIds = new Set(existing.variants.map((v) => v.id));
      for (const v of p.variants) {
        if (v.id && existingIds.has(v.id)) {
          await tx.productVariant.update({ where: { id: v.id }, data: { sku: `TMP-${v.id}` } });
        }
      }
      for (const { id, ...v } of p.variants) {
        const values = { ...v, colorHex: v.colorHex ?? null };
        if (id && existingIds.has(id)) await tx.productVariant.update({ where: { id }, data: values });
        else await tx.productVariant.create({ data: { ...values, productId: p.id! } });
      }
    });

    // Fichiers d'images retirés : suppression du stockage (hors visuels de démo)
    const keptUrls = new Set(images.map((i) => i.url));
    await Promise.all(
      existing.images.filter((i) => !keptUrls.has(i.url)).map((i) => deleteStoredImage(i.url)),
    );

    revalidateCatalog(slug);
    if (existing.slug !== slug) revalidatePath(`/produit/${existing.slug}`);
    return ok("Produit enregistré.", { id: p.id });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return fail("Un SKU ou une combinaison taille/couleur existe déjà sur un autre produit.");
    }
    throw error;
  }
}

// -----------------------------------------------------------------------------
// Activation / suppression
// -----------------------------------------------------------------------------

export async function setProductActiveAction(id: string, active: boolean): Promise<ActionResult> {
  await requireStaff("products:manage");
  const product = await prisma.product.update({ where: { id }, data: { active } }).catch(() => null);
  if (!product) return fail("Produit introuvable.");
  revalidateCatalog(product.slug);
  return ok(active ? "Produit activé : visible en boutique." : "Produit désactivé : masqué de la boutique.");
}

export async function setProductFeaturedAction(id: string, featured: boolean): Promise<ActionResult> {
  await requireStaff("products:manage");
  const product = await prisma.product.update({ where: { id }, data: { featured } }).catch(() => null);
  if (!product) return fail("Produit introuvable.");
  revalidateCatalog(product.slug);
  return ok(featured ? "Produit mis en avant." : "Produit retiré de la mise en avant.");
}

/**
 * Suppression : définitive si le produit n'a jamais été commandé, sinon
 * suppression logique (masqué partout mais conservé pour l'historique des commandes).
 */
export async function deleteProductAction(id: string): Promise<ActionResult> {
  await requireStaff("products:manage");
  const product = await prisma.product.findUnique({ where: { id }, include: { images: true } });
  if (!product || product.deletedAt) return fail("Produit introuvable.");

  const ordered = await prisma.orderItem.count({ where: { variant: { productId: id } } });
  if (ordered > 0) {
    await prisma.$transaction([
      prisma.product.update({
        where: { id },
        // le slug est libéré pour pouvoir être réutilisé par un nouveau produit
        data: {
          deletedAt: new Date(),
          active: false,
          featured: false,
          slug: `${product.slug}-supprime-${Date.now()}`,
        },
      }),
      prisma.cartItem.deleteMany({ where: { variant: { productId: id } } }),
    ]);
    revalidateCatalog(product.slug);
    return ok("Produit archivé (déjà commandé : conservé pour l'historique des commandes).");
  }

  await prisma.product.delete({ where: { id } });
  await Promise.all(product.images.map((i) => deleteStoredImage(i.url)));
  revalidateCatalog(product.slug);
  return ok("Produit supprimé définitivement.");
}

/**
 * Import groupé : plusieurs liens d'images fournisseur (un par ligne, 12 max).
 * Traitement 3 par 3 ; chaque image est copiée sur notre stockage et normalisée.
 * Renvoie les images importées et la liste des liens en échec (avec la raison).
 */
export async function importProductImagesAction(
  urls: string[],
): Promise<ActionResult<{ images: { url: string }[]; failed: { url: string; reason: string }[] }>> {
  await requireStaff("products:manage");
  const list = [
    ...new Set((Array.isArray(urls) ? urls : []).map((u) => String(u).trim()).filter(Boolean)),
  ].slice(0, 12);
  if (!list.length) return fail("Collez au moins un lien d'image.");

  const results: ({ url: string } | { failed: string; reason: string })[] = [];
  for (let i = 0; i < list.length; i += 3) {
    const batch = await Promise.all(
      list.slice(i, i + 3).map(async (link) => {
        if (link.length > 2000) return { failed: link, reason: "Lien trop long." };
        try {
          const { buffer } = await safeFetchBuffer(link, { maxBytes: MAX_IMAGE_BYTES });
          return { url: await processAndStoreImage(buffer) };
        } catch (e) {
          const reason =
            e instanceof SafeFetchError || e instanceof ImageError ? e.message : "Import impossible.";
          if (!(e instanceof SafeFetchError || e instanceof ImageError)) console.error("[import]", e);
          return { failed: link, reason };
        }
      }),
    );
    results.push(...batch);
  }
  const images = results.flatMap((r) => ("url" in r ? [{ url: r.url }] : []));
  const failed = results.flatMap((r) => ("failed" in r ? [{ url: r.failed, reason: r.reason }] : []));
  const message = images.length
    ? `${images.length} image(s) importée(s).${failed.length ? ` ${failed.length} lien(s) en échec, restés dans le champ.` : ""}`
    : `Aucune image importée : ${failed[0]?.reason ?? "erreur"}`;
  return { ok: images.length > 0, message, data: { images, failed } };
}

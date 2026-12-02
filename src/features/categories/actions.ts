"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth/guards";
import { fail, fromZodError, ok, type ActionResult } from "@/lib/action-result";
import { slugify } from "@/lib/slug";

const categorySchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, { error: "Le nom est obligatoire." }).max(60),
  slug: z.string().trim().toLowerCase().max(80),
  gender: z.enum(["HOMME", "FEMME", "UNISEXE"], { error: "Choisissez un genre." }),
  parentId: z
    .string()
    .optional()
    .transform((v) => v || null),
  position: z.coerce.number().int().min(0).max(999).default(0),
});

export async function saveCategoryAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireStaff("categories:manage");
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const { id, parentId, ...rest } = parsed.data;
  const slug = slugify(rest.slug || `${rest.gender.toLowerCase()}-${rest.name}`);
  if (!slug) return { ok: false, message: "Slug invalide.", fieldErrors: { slug: ["Slug invalide."] } };
  if (id && parentId === id)
    return { ok: false, fieldErrors: { parentId: ["Une catégorie ne peut pas être son propre parent."] } };

  try {
    const data = { ...rest, slug, parentId };
    if (id) await prisma.category.update({ where: { id }, data });
    else await prisma.category.create({ data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        ok: false,
        message: "Ce slug est déjà utilisé.",
        fieldErrors: { slug: ["Ce slug est déjà utilisé."] },
      };
    }
    throw error;
  }
  revalidatePath("/admin/categories");
  revalidatePath("/", "layout");
  return ok(id ? "Catégorie modifiée." : "Catégorie créée.");
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  await requireStaff("categories:manage");
  const [products, children] = await Promise.all([
    prisma.product.count({ where: { categoryId: id, deletedAt: null } }),
    prisma.category.count({ where: { parentId: id } }),
  ]);
  if (products)
    return fail(`Impossible : ${products} produit(s) utilisent cette catégorie. Déplacez-les d'abord.`);
  if (children) return fail("Impossible : cette catégorie contient des sous-catégories.");
  const archived = await prisma.product.count({ where: { categoryId: id } });
  if (archived)
    return fail("Impossible : des produits archivés (déjà commandés) sont rattachés à cette catégorie.");
  await prisma.category.delete({ where: { id } });
  revalidatePath("/admin/categories");
  revalidatePath("/", "layout");
  return ok("Catégorie supprimée.");
}

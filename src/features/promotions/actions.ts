"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth/guards";
import { fromZodError, ok, type ActionResult } from "@/lib/action-result";
import { dateInputToInstant } from "@/lib/dates";
import { optionalMoneyCents } from "@/lib/validation/money";

const promotionSchema = z
  .object({
    id: z.string().optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, { error: "3 caractères minimum." })
      .max(30)
      .regex(/^[A-Z0-9_-]+$/, { error: "Lettres, chiffres, - et _ uniquement (sans espace)." }),
    type: z.enum(["POURCENTAGE", "MONTANT_FIXE"]),
    value: z
      .string()
      .trim()
      .transform((v) => Number(v.replace(",", ".")))
      .refine((v) => Number.isFinite(v) && v > 0, { error: "Valeur invalide." }),
    startsAt: z.string().transform((v, ctx) => {
      const d = dateInputToInstant(v);
      if (!d) ctx.addIssue({ code: "custom", message: "Date de début invalide." });
      return d!;
    }),
    endsAt: z.string().transform((v, ctx) => {
      const d = dateInputToInstant(v, true);
      if (!d) ctx.addIssue({ code: "custom", message: "Date de fin invalide." });
      return d!;
    }),
    minAmount: optionalMoneyCents("Le montant minimum"),
    maxUses: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : Number(v)))
      .refine((v) => v === null || (Number.isInteger(v) && v > 0), {
        error: "Nombre entier positif ou vide.",
      }),
    active: z.boolean(),
  })
  .superRefine((p, ctx) => {
    if (p.type === "POURCENTAGE" && (!Number.isInteger(p.value) || p.value > 90)) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Pourcentage entier entre 1 et 90." });
    }
    if (p.endsAt && p.startsAt && p.endsAt <= p.startsAt) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "La fin doit être après le début." });
    }
  });

export async function savePromotionAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireStaff("promotions:manage");
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const parsed = promotionSchema.safeParse({ ...raw, active: raw.active === "on" });
  if (!parsed.success) return fromZodError(parsed.error);
  const { id, value, type, ...rest } = parsed.data;
  // Montant fixe saisi en MAD → stocké en centimes ; pourcentage stocké tel quel
  const data = { ...rest, type, value: type === "MONTANT_FIXE" ? Math.round(value * 100) : value };

  try {
    if (id) await prisma.promotion.update({ where: { id }, data });
    else await prisma.promotion.create({ data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, message: "Ce code existe déjà.", fieldErrors: { code: ["Ce code existe déjà."] } };
    }
    throw error;
  }
  revalidatePath("/admin/promotions");
  return ok(id ? "Code promo modifié." : "Code promo créé.");
}

export async function togglePromotionAction(id: string, active: boolean): Promise<ActionResult> {
  await requireStaff("promotions:manage");
  await prisma.promotion.update({ where: { id }, data: { active } });
  revalidatePath("/admin/promotions");
  return ok(active ? "Code promo activé." : "Code promo désactivé.");
}

/** Suppression : les commandes passées gardent une copie du code utilisé. */
export async function deletePromotionAction(id: string): Promise<ActionResult> {
  await requireStaff("promotions:manage");
  await prisma.promotion.delete({ where: { id } });
  revalidatePath("/admin/promotions");
  return ok("Code promo supprimé.");
}

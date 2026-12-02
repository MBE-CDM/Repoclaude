"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/guards";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { fail, fromZodError, ok, type ActionResult } from "@/lib/action-result";
import { newPasswordSchema, phoneSchema } from "@/features/auth/schemas";
import { SHIPPING_COUNTRIES } from "@/features/checkout/countries";

/** Actions de l'espace client : chaque action ne touche qu'aux données du compte connecté. */

const profileSchema = z.object({
  firstName: z.string().trim().min(1, { error: "Le prénom est obligatoire." }).max(60),
  lastName: z.string().trim().min(1, { error: "Le nom est obligatoire." }).max(60),
  phone: phoneSchema,
});

export async function updateProfileAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  await prisma.user.update({
    where: { id: user.id },
    data: { ...parsed.data, phone: parsed.data.phone ?? null },
  });
  revalidatePath("/compte", "layout");
  return ok("Profil mis à jour.");
}

const passwordSchema = z
  .object({
    current: z.string().min(1, { error: "Saisissez votre mot de passe actuel." }),
    password: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    error: "Les mots de passe ne correspondent pas.",
    path: ["confirm"],
  });

export async function changePasswordAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const account = await prisma.user.findUnique({ where: { id: user.id } });
  if (!account || !(await verifyPassword(parsed.data.current, account.password))) {
    return {
      ok: false,
      message: "Mot de passe actuel incorrect.",
      fieldErrors: { current: ["Mot de passe actuel incorrect."] },
    };
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { password: await hashPassword(parsed.data.password) },
  });
  return ok("Mot de passe modifié.");
}

const addressSchema = z.object({
  id: z.string().optional(),
  label: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => v || null),
  fullName: z.string().trim().min(1, { error: "Le nom est obligatoire." }).max(80),
  phone: phoneSchema,
  line1: z.string().trim().min(1, { error: "L'adresse est obligatoire." }).max(120),
  line2: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null),
  city: z.string().trim().min(1, { error: "La ville est obligatoire." }).max(60),
  postalCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 -]{3,10}$/, { error: "Code postal invalide." }),
  country: z.enum(SHIPPING_COUNTRIES, { error: "Pays non pris en charge." }),
  isDefault: z.boolean(),
});

export async function saveAddressAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const parsed = addressSchema.safeParse({ ...raw, isDefault: raw.isDefault === "on" });
  if (!parsed.success) return fromZodError(parsed.error);
  const { id, ...data } = parsed.data;
  const values = { ...data, phone: data.phone ?? null };

  if (id) {
    const owned = await prisma.address.findFirst({ where: { id, userId: user.id } });
    if (!owned) return fail("Adresse introuvable.");
  }
  const count = await prisma.address.count({ where: { userId: user.id } });
  const makeDefault = values.isDefault || count === 0;
  await prisma.$transaction(async (tx) => {
    if (makeDefault) await tx.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
    if (id) await tx.address.update({ where: { id }, data: { ...values, isDefault: makeDefault } });
    else await tx.address.create({ data: { ...values, isDefault: makeDefault, userId: user.id } });
  });
  revalidatePath("/compte/adresses");
  return ok(id ? "Adresse modifiée." : "Adresse ajoutée.");
}

export async function deleteAddressAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const address = await prisma.address.findFirst({ where: { id, userId: user.id } });
  if (!address) return fail("Adresse introuvable.");
  await prisma.address.delete({ where: { id } });
  if (address.isDefault) {
    const next = await prisma.address.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
    });
    if (next) await prisma.address.update({ where: { id: next.id }, data: { isDefault: true } });
  }
  revalidatePath("/compte/adresses");
  return ok("Adresse supprimée.");
}

"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth/guards";
import { hashPassword } from "@/lib/auth/password";
import { fail, fromZodError, ok, type ActionResult } from "@/lib/action-result";
import { emailSchema, newPasswordSchema } from "@/features/auth/schemas";

/**
 * Gestion de l'équipe (ADMIN uniquement).
 * Garde-fous : un admin ne peut ni se désactiver ni se rétrograder lui-même,
 * et il reste toujours au moins un ADMIN actif.
 */
const createSchema = z.object({
  firstName: z.string().trim().min(1, { error: "Prénom obligatoire." }).max(60),
  lastName: z.string().trim().min(1, { error: "Nom obligatoire." }).max(60),
  email: emailSchema,
  role: z.enum(["ADMIN", "MANAGER"]),
  password: newPasswordSchema,
});

export async function createStaffAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireStaff("users:manage");
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const { password, ...data } = parsed.data;
  try {
    await prisma.user.create({ data: { ...data, password: await hashPassword(password) } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        ok: false,
        message: "Cet email est déjà utilisé.",
        fieldErrors: { email: ["Cet email est déjà utilisé."] },
      };
    }
    throw error;
  }
  revalidatePath("/admin/utilisateurs");
  return ok("Membre de l'équipe créé. Communiquez-lui son mot de passe provisoire de façon sécurisée.");
}

async function otherActiveAdmins(excludeId: string) {
  return prisma.user.count({ where: { role: "ADMIN", active: true, id: { not: excludeId } } });
}

export async function updateStaffAction(
  userId: string,
  patch: { role?: "ADMIN" | "MANAGER"; active?: boolean },
): Promise<ActionResult> {
  const me = await requireStaff("users:manage");
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || target.role === "CLIENT") return fail("Utilisateur introuvable.");

  if (userId === me.id && (patch.active === false || patch.role === "MANAGER")) {
    return fail("Vous ne pouvez pas désactiver ou rétrograder votre propre compte.");
  }
  const losesAdmin = target.role === "ADMIN" && (patch.active === false || patch.role === "MANAGER");
  if (losesAdmin && (await otherActiveAdmins(userId)) === 0) {
    return fail("Il doit rester au moins un administrateur actif.");
  }
  if (patch.role && !["ADMIN", "MANAGER"].includes(patch.role)) return fail("Rôle invalide.");

  await prisma.user.update({ where: { id: userId }, data: patch });
  revalidatePath("/admin/utilisateurs");
  return ok("Compte mis à jour. Le changement s'applique en moins de 5 minutes.");
}

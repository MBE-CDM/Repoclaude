"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth/guards";
import { fail, ok, type ActionResult } from "@/lib/action-result";

/**
 * Activer / désactiver un compte client (ADMIN uniquement).
 * Un compte désactivé ne peut plus se connecter ; sa session en cours
 * expire à la prochaine resynchronisation (≤ 5 min).
 */
export async function setCustomerActiveAction(userId: string, active: boolean): Promise<ActionResult> {
  await requireStaff("customers:manage");
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== "CLIENT") return fail("Client introuvable.");
  await prisma.user.update({ where: { id: userId }, data: { active } });
  revalidatePath("/admin/clients");
  revalidatePath(`/admin/clients/${userId}`);
  return ok(active ? "Compte réactivé." : "Compte désactivé : le client ne peut plus se connecter.");
}

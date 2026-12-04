import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";

import { auth } from "@/auth";
import { can, isStaff, type Permission } from "@/lib/auth/permissions";

/**
 * Garde-fous à appeler en tête des pages serveur et des Server Actions.
 * Ils protègent chaque page et chaque action serveur (pas de middleware) : une action serveur
 * peut être appelée directement, sans passer par la page qui l'affiche.
 */

/** Session courante (mise en cache pour la durée de la requête). */
export const getSession = cache(() => auth());

export async function getCurrentUser() {
  return (await getSession())?.user ?? null;
}

/** Exige un utilisateur connecté (n'importe quel rôle). */
export async function requireUser(callbackUrl = "/compte") {
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return user;
}

/** Exige un membre du personnel (ADMIN/MANAGER), et optionnellement une permission. */
export async function requireStaff(permission?: Permission) {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (!isStaff(user.role)) redirect("/admin/login?error=not_staff");
  if (permission && !can(user.role, permission)) redirect("/admin?error=forbidden");
  return user;
}

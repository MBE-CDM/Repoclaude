import "server-only";
import crypto from "node:crypto";

import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { sendEmail } from "@/lib/email/mailer";
import { emailButton, emailLayout, escapeHtml } from "@/lib/email/layout";

/**
 * Réinitialisation du mot de passe :
 *  - jeton aléatoire 256 bits envoyé par email, seul son SHA-256 est stocké ;
 *  - valable 1 heure, usage unique ; une nouvelle demande invalide les précédents.
 */
const TOKEN_TTL_MS = 60 * 60 * 1000;

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email } });
  // Pas de compte ou compte désactivé : on ne fait rien, sans le signaler.
  if (!user || !user.active) return;

  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + TOKEN_TTL_MS) },
    }),
  ]);

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const link = `${baseUrl}/reinitialiser-mot-de-passe?token=${token}`;
  await sendEmail({
    to: user.email,
    subject: "Réinitialisation de votre mot de passe",
    text: `Bonjour ${user.firstName},\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n${link}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet email.`,
    html: emailLayout(
      "Réinitialisation de votre mot de passe",
      `<p>Bonjour ${escapeHtml(user.firstName)},</p>
       <p>Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe. Ce lien est valable 1 heure.</p>
       ${emailButton(link, "Choisir un nouveau mot de passe")}
       <p style="color:#666;font-size:13px">Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe reste inchangé.</p>`,
    ),
  });
}

/** Vérifie un jeton sans le consommer (affichage de la page). */
export async function isResetTokenValid(token: string): Promise<boolean> {
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  return !!record && !record.usedAt && record.expiresAt > new Date();
}

/** Consomme le jeton et met à jour le mot de passe. Retourne false si invalide/expiré. */
export async function resetPassword(token: string, newPassword: string): Promise<boolean> {
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.usedAt || record.expiresAt <= new Date()) return false;

  const password = await hashPassword(newPassword);
  // updateMany conditionnel : si deux requêtes arrivent en même temps, une seule gagne.
  const consumed = await prisma.passwordResetToken.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (consumed.count === 0) return false;

  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { password } }),
    prisma.passwordResetToken.deleteMany({ where: { userId: record.userId, id: { not: record.id } } }),
  ]);
  return true;
}

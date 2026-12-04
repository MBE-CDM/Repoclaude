/**
 * Réinitialisation SANS PERTE DE DONNÉES du mot de passe administrateur.
 * Exécutée au build si ADMIN_RESET_PASSWORD est défini (10 caractères minimum) :
 *   - le compte SEED_ADMIN_EMAIL (créé s'il n'existe pas) reçoit ce mot de passe,
 *     le rôle ADMIN et le statut actif ;
 *   - les tentatives de connexion échouées de cet email sont effacées.
 * Retirer ADMIN_RESET_PASSWORD de Vercel une fois la connexion réussie.
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

(async () => {
  const raw = process.env.ADMIN_RESET_PASSWORD;
  if (!raw) return;
  // Un copier-coller ajoute souvent un espace ou un retour à la ligne invisible.
  const password = raw.trim();
  const trimmed = raw.length !== password.length;
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@boutique.ma").trim().toLowerCase();
  if (password.length < 10) {
    console.warn("⚠️  ADMIN_RESET_PASSWORD ignoré : 10 caractères minimum.");
    return;
  }
  const hash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { password: hash, role: "ADMIN", active: true },
    create: { email, password: hash, role: "ADMIN", active: true, firstName: "Admin", lastName: "MBE" },
  });
  // Comptes dont l'email ne diffère que par la casse ou des espaces (ancien seed) : même mot de passe.
  const twins = await prisma.$executeRaw`
    UPDATE "User" SET password = ${hash}, role = 'ADMIN', active = true
    WHERE lower(trim(email)) = ${email} AND email <> ${email}`;
  await prisma.loginAttempt.deleteMany({});
  console.log(
    `🔑 Mot de passe administrateur réinitialisé pour ${email} ` +
      `(${password.length} caractères${trimmed ? ", espaces/retours à la ligne retirés" : ""}` +
      `${twins ? `, ${twins} doublon(s) d'email corrigé(s)` : ""}).`,
  );
})()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

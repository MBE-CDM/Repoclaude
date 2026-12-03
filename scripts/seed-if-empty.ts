/**
 * Chargement initial SANS RISQUE pour la production : n'exécute le seed que si
 * la base ne contient encore aucun utilisateur (premier déploiement).
 * Les déploiements suivants ne touchent jamais aux données.
 *   npx tsx scripts/seed-if-empty.ts
 */
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

(async () => {
  const users = await prisma.user.count();
  await prisma.$disconnect();
  if (users > 0) {
    console.log(`ℹ️  Base déjà initialisée (${users} utilisateur(s)) : chargement ignoré.`);
    return;
  }
  console.log("🌱 Base vide : chargement initial…");
  execFileSync("npx", ["tsx", "prisma/seed.ts"], {
    stdio: "inherit",
    env: { ...process.env, SEED_MODE: process.env.SEED_MODE ?? "production" },
  });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

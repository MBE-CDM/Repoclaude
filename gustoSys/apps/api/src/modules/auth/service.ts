import { empreintePin } from '@gustosys/shared/hash';
import type { Role } from '@gustosys/shared';
import { config } from '../../config';
import { prisma } from '../../db';

export const hacherPin = (pin: string) => empreintePin(pin, config.pinPepper);

export async function trouverParPin(pin: string) {
  if (!/^\d{4}$/.test(pin)) return null;
  const u = await prisma.utilisateur.findUnique({ where: { pinHmac: hacherPin(pin) } });
  if (!u || !u.actif) return null;
  return { uid: u.id, nom: u.nom, role: u.role as Role };
}

/**
 * Anti-force brute : 5 échecs → blocage 60 s par adresse (10 000 PIN possibles seulement).
 * Compteur en base pour être partagé entre toutes les instances serverless.
 */
const SEUIL = 5;
const BLOCAGE_MS = 60_000;

export async function estBloque(cle: string): Promise<number> {
  const e = await prisma.tentativeConnexion.findUnique({ where: { cle } });
  const reste = (e?.bloqueJusqua?.getTime() ?? 0) - Date.now();
  return reste > 0 ? Math.ceil(reste / 1000) : 0;
}

export async function noterEchec(cle: string) {
  const e = await prisma.tentativeConnexion.upsert({ where: { cle }, create: { cle, echecs: 1 }, update: { echecs: { increment: 1 } } });
  if (e.echecs >= SEUIL) {
    await prisma.tentativeConnexion.update({ where: { cle }, data: { echecs: 0, bloqueJusqua: new Date(Date.now() + BLOCAGE_MS) } });
  }
}

export async function reinitialiserEchecs(cle: string) {
  await prisma.tentativeConnexion.deleteMany({ where: { cle } });
}

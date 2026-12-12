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

/** Anti-force brute : 5 échecs → blocage 60 s par adresse. 10 000 PIN possibles seulement. */
const echecs = new Map<string, { n: number; jusqua: number }>();

export function estBloque(cle: string): number {
  const e = echecs.get(cle);
  if (!e) return 0;
  const reste = e.jusqua - Date.now();
  return reste > 0 ? Math.ceil(reste / 1000) : 0;
}

export function noterEchec(cle: string) {
  const e = echecs.get(cle) ?? { n: 0, jusqua: 0 };
  e.n += 1;
  if (e.n >= 5) {
    e.jusqua = Date.now() + 60_000;
    e.n = 0;
  }
  echecs.set(cle, e);
}

export function reinitialiserEchecs(cle: string) {
  echecs.delete(cle);
}

import { hashChaine, HASH_GENESE } from '@gustosys/shared/hash';
import type { ActionAudit } from '@gustosys/shared';
import { prisma, type Tx } from '../db';
import { sequentiel, verrouiller } from './verrou';

export function contenuAudit(e: { sequence: number; action: string; utilisateurId: number | null; cible: string | null; detailsJson: string; createdAt: Date }) {
  return {
    sequence: e.sequence,
    action: e.action,
    utilisateurId: e.utilisateurId,
    cible: e.cible,
    details: e.detailsJson,
    createdAt: e.createdAt.toISOString(),
  };
}

async function inserer(tx: Tx, action: ActionAudit, utilisateurId: number | null, cible: string | null, details: unknown, date?: Date) {
  await verrouiller(tx, 'chaine');
  const dernier = await tx.journalAudit.findFirst({ orderBy: { sequence: 'desc' } });
  const sequence = (dernier?.sequence ?? 0) + 1;
  const hashPrecedent = dernier?.hash ?? HASH_GENESE;
  const createdAt = date ?? new Date();
  const detailsJson = JSON.stringify(details ?? {});
  const hash = hashChaine(hashPrecedent, contenuAudit({ sequence, action, utilisateurId, cible, detailsJson, createdAt }));
  return tx.journalAudit.create({ data: { sequence, action, utilisateurId, cible, detailsJson, hashPrecedent, hash, createdAt } });
}

/**
 * Inscrit une action sensible dans le journal d'audit chaîné.
 * Passer `tx` pour l'inclure dans une transaction déjà ouverte (appelant déjà sérialisé).
 */
export function auditer(action: ActionAudit, utilisateurId: number | null, cible: string | null, details?: unknown, tx?: Tx, date?: Date) {
  if (tx) return inserer(tx, action, utilisateurId, cible, details, date);
  return sequentiel('chaine', () => prisma.$transaction((t) => inserer(t, action, utilisateurId, cible, details)));
}

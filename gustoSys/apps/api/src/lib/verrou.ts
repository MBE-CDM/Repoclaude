import type { Tx } from '../db';

/**
 * Sérialisation des écritures chaînées (tickets, audit, clôtures).
 *
 * L'application peut tourner sur plusieurs instances serverless en parallèle :
 * un mutex en mémoire ne suffit plus. On prend donc un verrou consultatif
 * PostgreSQL de transaction (`pg_advisory_xact_lock`), relâché automatiquement
 * au COMMIT/ROLLBACK. Deux transactions ne peuvent ainsi jamais lire le même
 * « dernier hash ». Le verrou est réentrant au sein d'une même transaction.
 */
export const VERROUS = { chaine: 286_001, session: 286_002 } as const;

export async function verrouiller(tx: Tx, cle: keyof typeof VERROUS) {
  await tx.$queryRawUnsafe(`SELECT 1 AS ok FROM (SELECT pg_advisory_xact_lock(${VERROUS[cle]})) AS v`);
}

/** File d'exécution en mémoire : limite la contention au sein d'une même instance (optimisation). */
const files = new Map<string, Promise<unknown>>();

export function sequentiel<T>(cle: string, fn: () => Promise<T>): Promise<T> {
  const precedent = files.get(cle) ?? Promise.resolve();
  const suivant = precedent.catch(() => undefined).then(fn);
  files.set(cle, suivant.catch(() => undefined));
  return suivant;
}

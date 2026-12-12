import { assertCentimes } from './money';
import type { ModePaiement } from './types';

export interface PaiementSaisi {
  mode: ModePaiement;
  /** Montant remis par le client sur ce moyen de paiement. */
  montantCents: number;
}

export interface PaiementRetenu {
  mode: ModePaiement;
  /** Part affectée au ticket. */
  montantCents: number;
  recuCents?: number;
  renduCents?: number;
}

export interface ResultatPaiement {
  ok: boolean;
  erreurs: string[];
  totalRecuCents: number;
  resteADuCents: number;
  renduCents: number;
  paiements: PaiementRetenu[];
}

/** Rendu de monnaie simple. Lève une erreur si le montant reçu est insuffisant. */
export function renduMonnaie(dueCents: number, recuCents: number): number {
  assertCentimes(dueCents, 'dû');
  assertCentimes(recuCents, 'reçu');
  if (recuCents < dueCents) throw new Error('Montant reçu insuffisant');
  return recuCents - dueCents;
}

export const COUPURES_CENTS = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

/** Décomposition du rendu en billets et pièces (algorithme glouton, optimal pour l'euro). */
export function decomposerRendu(renduCents: number): { coupureCents: number; nombre: number }[] {
  assertCentimes(renduCents, 'rendu');
  let reste = renduCents;
  const res: { coupureCents: number; nombre: number }[] = [];
  for (const c of COUPURES_CENTS) {
    const n = Math.floor(reste / c);
    if (n > 0) {
      res.push({ coupureCents: c, nombre: n });
      reste -= n * c;
    }
  }
  return res;
}

/**
 * Valide un encaissement (simple ou mixte).
 * Règles :
 *  - le titre-restaurant est plafonné (25 € par défaut) et ne donne jamais lieu à rendu ;
 *  - la CB ne peut pas dépasser le reste dû ;
 *  - seules les espèces donnent lieu à un rendu de monnaie.
 */
export function validerPaiements(
  totalTtcCents: number,
  saisis: PaiementSaisi[],
  opts: { plafondTitreRestoCents: number },
): ResultatPaiement {
  const erreurs: string[] = [];
  assertCentimes(totalTtcCents, 'total');
  for (const p of saisis) {
    assertCentimes(p.montantCents, 'paiement');
    if (p.montantCents <= 0) erreurs.push('Chaque paiement doit être positif');
  }
  const somme = (m: ModePaiement) => saisis.filter((p) => p.mode === m).reduce((s, p) => s + p.montantCents, 0);
  const tr = somme('TITRE_RESTAURANT');
  const cb = somme('CB');
  const esp = somme('ESPECES');

  if (tr > opts.plafondTitreRestoCents) {
    erreurs.push(`Titre-restaurant plafonné à ${(opts.plafondTitreRestoCents / 100).toFixed(2).replace('.', ',')} € par jour`);
  }
  if (tr > totalTtcCents) erreurs.push('Le titre-restaurant ne peut pas dépasser le total (pas de rendu)');
  if (tr + cb > totalTtcCents) erreurs.push('La carte bancaire ne peut pas dépasser le reste dû');

  const totalRecu = tr + cb + esp;
  const resteADu = Math.max(0, totalTtcCents - totalRecu);
  if (resteADu > 0) erreurs.push('Paiement incomplet');

  const resteEspeces = Math.max(0, totalTtcCents - tr - cb);
  const rendu = esp > 0 ? Math.max(0, esp - resteEspeces) : 0;

  const paiements: PaiementRetenu[] = [];
  if (tr > 0) paiements.push({ mode: 'TITRE_RESTAURANT', montantCents: tr });
  if (cb > 0) paiements.push({ mode: 'CB', montantCents: cb });
  if (esp > 0) paiements.push({ mode: 'ESPECES', montantCents: esp - rendu, recuCents: esp, renduCents: rendu });

  return {
    ok: erreurs.length === 0,
    erreurs,
    totalRecuCents: totalRecu,
    resteADuCents: resteADu,
    renduCents: rendu,
    paiements,
  };
}

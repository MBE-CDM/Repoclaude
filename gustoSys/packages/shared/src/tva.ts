import { assertCentimes, divArrondi, repartir } from './money';
import type { ModeConso } from './types';

export const TAUX_TVA = { NORMAL: 2000, INTERMEDIAIRE: 1000, REDUIT: 550 } as const;

/**
 * HT = TTC / (1 + taux), arrondi au centime.
 * Calcul entier : HT = round(TTC × 10000 / (10000 + taux_bp)).
 */
export function htDepuisTtc(ttcCents: number, tauxBp: number): number {
  assertCentimes(ttcCents, 'TTC');
  return divArrondi(ttcCents * 10000, 10000 + tauxBp);
}

/** TTC = HT × (1 + taux), arrondi au centime. */
export function ttcDepuisHt(htCents: number, tauxBp: number): number {
  assertCentimes(htCents, 'HT');
  return divArrondi(htCents * (10000 + tauxBp), 10000);
}

export interface MontantsTva {
  tauxBp: number;
  htCents: number;
  tvaCents: number;
  ttcCents: number;
}

/** Décompose un montant TTC d'une ligne : la TVA est la différence TTC − HT (aucune perte de centime). */
export function decomposerTtc(ttcCents: number, tauxBp: number): MontantsTva {
  const htCents = htDepuisTtc(ttcCents, tauxBp);
  return { tauxBp, htCents, tvaCents: ttcCents - htCents, ttcCents };
}

/**
 * Ventilation par taux : chaque ligne est arrondie individuellement puis on somme
 * (règle « arrondi par ligne puis somme »).
 */
export function ventilerParTaux(lignes: MontantsTva[]): MontantsTva[] {
  const parTaux = new Map<number, MontantsTva>();
  for (const l of lignes) {
    const cur = parTaux.get(l.tauxBp) ?? { tauxBp: l.tauxBp, htCents: 0, tvaCents: 0, ttcCents: 0 };
    cur.htCents += l.htCents;
    cur.tvaCents += l.tvaCents;
    cur.ttcCents += l.ttcCents;
    parTaux.set(l.tauxBp, cur);
  }
  return [...parTaux.values()].sort((a, b) => a.tauxBp - b.tauxBp);
}

/** Taux applicable à un produit selon le mode de consommation. La livraison suit le taux « à emporter ». */
export function tauxPourMode(
  produit: { tvaSurPlaceBp: number; tvaEmporterBp: number },
  mode: ModeConso,
): number {
  return mode === 'SUR_PLACE' ? produit.tvaSurPlaceBp : produit.tvaEmporterBp;
}

/**
 * Répartit le prix TTC d'une formule entre ses composants au prorata de leur prix
 * de référence (méthode admise pour les menus à taux multiples).
 */
export function ventilerFormule(
  prixFormuleTtcCents: number,
  composants: { prixReferenceTtcCents: number; tauxBp: number }[],
): MontantsTva[] {
  const parts = repartir(prixFormuleTtcCents, composants.map((c) => c.prixReferenceTtcCents));
  return composants.map((c, i) => decomposerTtc(parts[i], c.tauxBp));
}

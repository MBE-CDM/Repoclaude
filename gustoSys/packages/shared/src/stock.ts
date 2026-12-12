import type { ModeConso } from './types';
import { ecartJours, jourParis } from './dates';

export interface ConsommationRecette {
  ingredientId: number;
  quantiteMilli: number;
  emporterSeulement?: boolean;
}

export interface LigneVendue {
  quantite: number;
  recette: ConsommationRecette[];
  /** Suppléments et options : consommations additionnelles par unité vendue. */
  extras?: ConsommationRecette[];
  /** Pour une formule : recettes des composants. */
  composants?: { recette: ConsommationRecette[]; extras?: ConsommationRecette[] }[];
}

/**
 * Besoins en ingrédients pour un ensemble de lignes (positif = à décrémenter).
 * Les consommations « emporter seulement » (boîte à pizza) ne s'appliquent pas sur place.
 */
export function besoinsIngredients(lignes: LigneVendue[], mode: ModeConso): Map<number, number> {
  const besoins = new Map<number, number>();
  const ajouter = (conso: ConsommationRecette[] | undefined, q: number) => {
    for (const c of conso ?? []) {
      if (c.emporterSeulement && mode === 'SUR_PLACE') continue;
      besoins.set(c.ingredientId, (besoins.get(c.ingredientId) ?? 0) + c.quantiteMilli * q);
    }
  };
  for (const l of lignes) {
    ajouter(l.recette, l.quantite);
    ajouter(l.extras, l.quantite);
    for (const comp of l.composants ?? []) {
      ajouter(comp.recette, l.quantite);
      ajouter(comp.extras, l.quantite);
    }
  }
  return besoins;
}

/** Applique le décrément : retourne les nouveaux stocks (peuvent devenir négatifs : la vente n'est jamais bloquée). */
export function appliquerDecrement(stocks: Map<number, number>, besoins: Map<number, number>): Map<number, number> {
  const res = new Map(stocks);
  for (const [id, q] of besoins) res.set(id, (res.get(id) ?? 0) - q);
  return res;
}

export type NiveauStock = 'OK' | 'BAS' | 'RUPTURE';

export interface StatutIngredient {
  niveau: NiveauStock;
  dlcProche: boolean;
  dlcDepassee: boolean;
  joursAvantDlc: number | null;
}

/**
 * Statut d'alerte d'un ingrédient :
 *  - RUPTURE (rouge) : stock ≤ 0 ;
 *  - BAS (orange) : stock ≤ seuil ;
 *  - DLC proche : à J-2 ou moins.
 */
export function statutIngredient(
  i: { stockMilli: number; seuilMilli: number; dlc?: Date | string | null },
  aujourdhui: Date = new Date(),
): StatutIngredient {
  const niveau: NiveauStock = i.stockMilli <= 0 ? 'RUPTURE' : i.stockMilli <= i.seuilMilli ? 'BAS' : 'OK';
  let joursAvantDlc: number | null = null;
  if (i.dlc) {
    const dlc = typeof i.dlc === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(i.dlc) ? i.dlc : new Date(i.dlc).toISOString().slice(0, 10);
    joursAvantDlc = ecartJours(jourParis(aujourdhui), dlc);
  }
  return {
    niveau,
    joursAvantDlc,
    dlcProche: joursAvantDlc !== null && joursAvantDlc <= 2 && joursAvantDlc >= 0,
    dlcDepassee: joursAvantDlc !== null && joursAvantDlc < 0,
  };
}

/**
 * Un produit est indisponible si un ingrédient obligatoire de sa recette
 * ne permet plus d'en préparer une unité.
 */
export function produitDisponible(
  recette: ConsommationRecette[],
  stocks: Map<number, number>,
  mode: ModeConso = 'EMPORTER',
): boolean {
  return recette.every((r) => {
    if (r.emporterSeulement && mode === 'SUR_PLACE') return true;
    return (stocks.get(r.ingredientId) ?? 0) >= r.quantiteMilli && (stocks.get(r.ingredientId) ?? 0) > 0;
  });
}

/** Quantité suggérée pour la liste de courses = 2 × seuil − stock (jamais négative). */
export function quantiteSuggeree(stockMilli: number, seuilMilli: number): number {
  return Math.max(0, 2 * seuilMilli - stockMilli);
}

/** Écart d'inventaire : compté − théorique (négatif = manquant). */
export function ecartInventaire(theoriqueMilli: number, compteMilli: number): number {
  return compteMilli - theoriqueMilli;
}

/** Formatage d'une quantité en millièmes : 1500 kg → « 1,5 kg ». */
export function formatQuantite(milli: number, unite: 'KG' | 'L' | 'PIECE'): string {
  const lib = unite === 'KG' ? 'kg' : unite === 'L' ? 'L' : milli === 1000 || milli === -1000 ? 'pièce' : 'pièces';
  const val = (milli / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  return `${val} ${lib}`;
}

/** Saisie « 0,12 » → 120 millièmes. */
export function parseQuantite(saisie: string): number | null {
  const s = saisie.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{0,3})?$/.test(s)) return null;
  const negatif = s.startsWith('-');
  const [ent, dec = ''] = s.replace('-', '').split('.');
  const v = parseInt(ent, 10) * 1000 + parseInt(dec.padEnd(3, '0') || '0', 10);
  return negatif ? -v : v;
}

import { divArrondi } from './money';
import { htDepuisTtc, ttcDepuisHt } from './tva';

export interface LigneRecetteCout {
  /** Quantité en millièmes d'unité (0,120 kg = 120). */
  quantiteMilli: number;
  /** Prix d'achat HT par unité (kg, L ou pièce), en centimes. */
  prixUnitaireHtCents: number;
}

/** Coût matière = Σ (quantité × prix unitaire), calculé exactement puis arrondi une seule fois au centime. */
export function coutMatiere(recette: LigneRecetteCout[]): number {
  const milliCentimes = recette.reduce((s, l) => s + l.quantiteMilli * l.prixUnitaireHtCents, 0);
  return divArrondi(milliCentimes, 1000);
}

export type NiveauFoodCost = 'BON' | 'ATTENTION' | 'ALERTE';

export interface IndicateursMarge {
  prixTtcCents: number;
  prixHtCents: number;
  coutMatiereCents: number;
  margeBruteCents: number;
  /** Marge / prix HT, en points de base. */
  tauxMargeBp: number;
  /** Coût matière / prix HT, en points de base. */
  foodCostBp: number;
  /** Prix HT / coût matière, en centièmes (330 = 3,30). null si coût nul. */
  coefficientCentiemes: number | null;
  niveau: NiveauFoodCost;
  /** Prix TTC conseillé pour atteindre le food cost cible. */
  prixConseilleTtcCents: number | null;
}

export function indicateursMarge(p: {
  prixTtcCents: number;
  tauxBp: number;
  coutMatiereCents: number;
  foodCostCibleBp: number;
  foodCostAlerteBp: number;
}): IndicateursMarge {
  const prixHt = htDepuisTtc(p.prixTtcCents, p.tauxBp);
  const marge = prixHt - p.coutMatiereCents;
  const tauxMarge = prixHt > 0 ? divArrondi(marge * 10000, prixHt) : 0;
  const foodCost = prixHt > 0 ? divArrondi(p.coutMatiereCents * 10000, prixHt) : 0;
  const coef = p.coutMatiereCents > 0 ? divArrondi(prixHt * 100, p.coutMatiereCents) : null;
  const niveau: NiveauFoodCost =
    foodCost > p.foodCostAlerteBp ? 'ALERTE' : foodCost > p.foodCostCibleBp ? 'ATTENTION' : 'BON';
  return {
    prixTtcCents: p.prixTtcCents,
    prixHtCents: prixHt,
    coutMatiereCents: p.coutMatiereCents,
    margeBruteCents: marge,
    tauxMargeBp: tauxMarge,
    foodCostBp: foodCost,
    coefficientCentiemes: coef,
    niveau,
    prixConseilleTtcCents: prixConseille(p.coutMatiereCents, p.foodCostCibleBp, p.tauxBp),
  };
}

/** Prix TTC conseillé : HT = coût / food cost cible, puis TTC arrondi aux 10 centimes supérieurs. */
export function prixConseille(coutMatiereCents: number, foodCostCibleBp: number, tauxBp: number): number | null {
  if (foodCostCibleBp <= 0 || coutMatiereCents <= 0) return null;
  const ht = Math.ceil((coutMatiereCents * 10000) / foodCostCibleBp);
  const ttc = ttcDepuisHt(ht, tauxBp);
  return Math.ceil(ttc / 10) * 10;
}

/** Seuil de rentabilité (CA HT) = charges fixes / taux de marge brute moyen. */
export function seuilRentabilite(chargesFixesCents: number, tauxMargeBp: number): number | null {
  if (tauxMargeBp <= 0) return null;
  return divArrondi(chargesFixesCents * 10000, tauxMargeBp);
}

/**
 * Date (jour du mois) à laquelle le seuil est atteint ou estimé.
 * caJours : CA HT réalisé par jour depuis le début du mois (index 0 = 1er du mois).
 */
export function estimationAtteinteSeuil(
  seuilCents: number,
  caJours: number[],
  nbJoursMois: number,
): { jour: number | null; atteint: boolean; projeteFinMoisCents: number } {
  let cumul = 0;
  for (let i = 0; i < caJours.length; i++) {
    cumul += caJours[i];
    if (cumul >= seuilCents) return { jour: i + 1, atteint: true, projeteFinMoisCents: projeter(caJours, nbJoursMois) };
  }
  const moyenne = caJours.length ? cumul / caJours.length : 0;
  const projete = projeter(caJours, nbJoursMois);
  if (moyenne <= 0) return { jour: null, atteint: false, projeteFinMoisCents: projete };
  const jour = caJours.length + Math.ceil((seuilCents - cumul) / moyenne);
  return { jour: jour <= nbJoursMois ? jour : null, atteint: false, projeteFinMoisCents: projete };
}

function projeter(caJours: number[], nbJoursMois: number): number {
  if (!caJours.length) return 0;
  const cumul = caJours.reduce((a, b) => a + b, 0);
  return Math.round((cumul / caJours.length) * nbJoursMois);
}

export type QuadrantMenu = 'STAR' | 'CHEVAL_DE_LABOUR' | 'ENIGME' | 'POIDS_MORT';
export const LIBELLES_QUADRANT: Record<QuadrantMenu, string> = {
  STAR: 'Star (populaire et rentable)',
  CHEVAL_DE_LABOUR: 'Cheval de labour (populaire, peu rentable)',
  ENIGME: 'Énigme (rentable, peu vendu)',
  POIDS_MORT: 'Poids mort (peu vendu, peu rentable)',
};

/**
 * Matrice popularité × marge (méthode Kasavana & Smith) :
 *  - populaire si part des ventes ≥ 70 % de la part moyenne (1/n) ;
 *  - rentable si marge unitaire ≥ marge unitaire moyenne pondérée.
 */
export function matriceMenu<T extends { quantite: number; margeUnitaireCents: number }>(
  produits: T[],
): (T & { quadrant: QuadrantMenu })[] {
  const n = produits.length;
  const totalQ = produits.reduce((s, p) => s + p.quantite, 0);
  if (n === 0 || totalQ === 0) return produits.map((p) => ({ ...p, quadrant: 'POIDS_MORT' as const }));
  const margeMoy = produits.reduce((s, p) => s + p.margeUnitaireCents * p.quantite, 0) / totalQ;
  return produits.map((p) => {
    const populaire = p.quantite * n * 10 >= totalQ * 7;
    const rentable = p.margeUnitaireCents >= margeMoy;
    const quadrant: QuadrantMenu = populaire
      ? rentable ? 'STAR' : 'CHEVAL_DE_LABOUR'
      : rentable ? 'ENIGME' : 'POIDS_MORT';
    return { ...p, quadrant };
  });
}

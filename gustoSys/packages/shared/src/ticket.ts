import { assertCentimes, divArrondi, repartir } from './money';
import { decomposerTtc, ventilerParTaux, type MontantsTva } from './tva';

export interface SupplementSaisi {
  supplementId: number;
  nom: string;
  prixTtcCents: number;
}

export interface OptionSaisie {
  groupeId: number;
  choixId: number;
  nom: string;
}

/** Composant d'une formule (ex. la pizza, la boisson et le dessert d'un menu). */
export interface ComposantSaisi {
  etapeId: number;
  produitId: number;
  libelle: string;
  /** Prix TTC du produit vendu seul : sert de clé de répartition du prix de la formule. */
  prixReferenceTtcCents: number;
  tauxBp: number;
  options?: OptionSaisie[];
}

export interface LigneSaisie {
  cle: string;
  produitId: number;
  libelle: string;
  quantite: number;
  prixBaseTtcCents: number;
  tauxBp: number;
  supplements?: SupplementSaisi[];
  options?: OptionSaisie[];
  composants?: ComposantSaisi[];
  commentaire?: string;
}

export type Remise =
  | { type: 'POURCENT'; valeur: number } // points de base : 1000 = 10 %
  | { type: 'MONTANT'; valeur: number }; // centimes

export interface LigneCalculee {
  cle: string;
  quantite: number;
  prixUnitaireTtcCents: number;
  sousTotalTtcCents: number;
  remiseCents: number;
  totalTtcCents: number;
  totalHtCents: number;
  totalTvaCents: number;
  tauxBp: number;
  /** Une entrée par taux de TVA présent dans la ligne (plusieurs pour une formule). */
  fragments: MontantsTva[];
}

export interface TicketCalcule {
  lignes: LigneCalculee[];
  sousTotalTtcCents: number;
  remiseCents: number;
  totalTtcCents: number;
  totalHtCents: number;
  totalTvaCents: number;
  ventilation: MontantsTva[];
}

export function prixUnitaireLigne(l: Pick<LigneSaisie, 'prixBaseTtcCents' | 'supplements'>): number {
  return l.prixBaseTtcCents + (l.supplements ?? []).reduce((s, x) => s + x.prixTtcCents, 0);
}

export function montantRemise(sousTotalCents: number, remise?: Remise | null): number {
  if (!remise) return 0;
  if (remise.type === 'POURCENT') {
    if (remise.valeur < 0 || remise.valeur > 10000) throw new Error('Remise en % invalide');
    return divArrondi(sousTotalCents * remise.valeur, 10000);
  }
  assertCentimes(remise.valeur, 'remise');
  if (remise.valeur < 0) throw new Error('Remise négative');
  return Math.min(remise.valeur, sousTotalCents);
}

interface FragmentBrut {
  ligne: number;
  tauxBp: number;
  ttcCents: number;
}

/** Montants TTC bruts par taux pour une ligne, avant remise. */
function fragmentsBruts(l: LigneSaisie, index: number): FragmentBrut[] {
  const q = l.quantite;
  const suppl = (l.supplements ?? []).reduce((s, x) => s + x.prixTtcCents, 0);
  if (l.composants && l.composants.length > 0) {
    const parts = repartir(l.prixBaseTtcCents * q, l.composants.map((c) => c.prixReferenceTtcCents));
    const frs = l.composants.map((c, i) => ({ ligne: index, tauxBp: c.tauxBp, ttcCents: parts[i] }));
    if (suppl) frs.push({ ligne: index, tauxBp: l.tauxBp, ttcCents: suppl * q });
    return frs;
  }
  return [{ ligne: index, tauxBp: l.tauxBp, ttcCents: (l.prixBaseTtcCents + suppl) * q }];
}

/**
 * Calcule un ticket complet : sous-total, remise répartie au prorata,
 * HT et TVA arrondis par ligne (et par taux dans la ligne) puis sommés.
 */
export function calculerTicket(lignes: LigneSaisie[], remise?: Remise | null): TicketCalcule {
  for (const l of lignes) {
    if (!Number.isInteger(l.quantite) || l.quantite === 0) throw new Error(`Quantité invalide pour ${l.libelle}`);
    assertCentimes(l.prixBaseTtcCents, 'prix');
  }
  const bruts = lignes.flatMap((l, i) => fragmentsBruts(l, i));
  const sousTotal = bruts.reduce((s, f) => s + f.ttcCents, 0);
  const remiseCents = montantRemise(sousTotal, remise);
  const remisesFragments = repartir(remiseCents, bruts.map((f) => Math.max(f.ttcCents, 0)));

  const calcul: LigneCalculee[] = lignes.map((l) => ({
    cle: l.cle,
    quantite: l.quantite,
    prixUnitaireTtcCents: prixUnitaireLigne(l),
    sousTotalTtcCents: 0,
    remiseCents: 0,
    totalTtcCents: 0,
    totalHtCents: 0,
    totalTvaCents: 0,
    tauxBp: l.tauxBp,
    fragments: [],
  }));

  bruts.forEach((f, k) => {
    const lc = calcul[f.ligne];
    const net = f.ttcCents - remisesFragments[k];
    lc.sousTotalTtcCents += f.ttcCents;
    lc.remiseCents += remisesFragments[k];
    const existant = lc.fragments.find((x) => x.tauxBp === f.tauxBp);
    if (existant) {
      // Regroupe le TTC par taux puis décompose une seule fois (arrondi par ligne et par taux).
      const total = existant.ttcCents + net;
      Object.assign(existant, decomposerTtc(total, f.tauxBp));
    } else {
      lc.fragments.push(decomposerTtc(net, f.tauxBp));
    }
  });

  for (const lc of calcul) {
    lc.totalTtcCents = lc.fragments.reduce((s, f) => s + f.ttcCents, 0);
    lc.totalHtCents = lc.fragments.reduce((s, f) => s + f.htCents, 0);
    lc.totalTvaCents = lc.fragments.reduce((s, f) => s + f.tvaCents, 0);
  }

  const ventilation = ventilerParTaux(calcul.flatMap((l) => l.fragments));
  return {
    lignes: calcul,
    sousTotalTtcCents: sousTotal,
    remiseCents,
    totalTtcCents: sousTotal - remiseCents,
    totalHtCents: ventilation.reduce((s, v) => s + v.htCents, 0),
    totalTvaCents: ventilation.reduce((s, v) => s + v.tvaCents, 0),
    ventilation,
  };
}

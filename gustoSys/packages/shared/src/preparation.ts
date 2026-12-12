/**
 * Écrans de préparation (pizzaiolo, sandwichs) : répartition d'un ticket entre les postes
 * et cycle de vie d'un bon. Ces données sont opérationnelles : elles ne font pas partie
 * des données fiscales chaînées et peuvent évoluer librement.
 */

export const POSTES = ['PIZZA', 'SANDWICH'] as const;
export type Poste = (typeof POSTES)[number];
export const LIBELLES_POSTE: Record<Poste, string> = {
  PIZZA: 'Pizzaiolo',
  SANDWICH: 'Sandwichs & tacos',
};
/** Segment d'URL de chaque écran : /preparation/pizza, /preparation/sandwich. */
export const SLUG_POSTE: Record<Poste, string> = { PIZZA: 'pizza', SANDWICH: 'sandwich' };
export function posteDepuisSlug(slug: string | undefined): Poste | null {
  return (POSTES.find((p) => SLUG_POSTE[p] === slug) ?? null);
}
export function estPoste(v: unknown): v is Poste {
  return typeof v === 'string' && (POSTES as readonly string[]).includes(v);
}

export const STATUTS_BON = ['A_PREPARER', 'EN_COURS', 'PRET', 'REMIS'] as const;
export type StatutBon = (typeof STATUTS_BON)[number];
export const LIBELLES_STATUT_BON: Record<StatutBon, string> = {
  A_PREPARER: 'À préparer',
  EN_COURS: 'En préparation',
  PRET: 'Prête',
  REMIS: 'Remise',
};
/** Statut suivant (bouton principal de la carte) ; null quand le bon est terminé. */
export function statutSuivant(s: StatutBon): StatutBon | null {
  const i = STATUTS_BON.indexOf(s);
  return i < STATUTS_BON.length - 1 ? STATUTS_BON[i + 1] : null;
}
/** Statut précédent (bouton « annuler la dernière action ») ; null au début. */
export function statutPrecedent(s: StatutBon): StatutBon | null {
  const i = STATUTS_BON.indexOf(s);
  return i > 0 ? STATUTS_BON[i - 1] : null;
}
/** Un changement de statut n'est permis que d'un cran, en avant ou en arrière. */
export function transitionPermise(de: StatutBon, vers: StatutBon): boolean {
  return statutSuivant(de) === vers || statutPrecedent(de) === vers;
}

/** Couleur d'alerte d'une commande selon son attente (minutes). */
export function niveauAttente(minutes: number): 'normal' | 'attention' | 'retard' {
  if (minutes >= 15) return 'retard';
  if (minutes >= 10) return 'attention';
  return 'normal';
}

export interface ArticlePreparation {
  libelle: string;
  quantite: number;
  /** Options et suppléments, dans l'ordre de saisie (« Sauce : Algérienne », « + Fromage »). */
  details: string[];
  commentaire: string | null;
  /** Nom de la formule quand l'article en est un composant (« Menu Pizza »). */
  formule: string | null;
}

export interface LignePourPreparation {
  produitId: number;
  libelle: string;
  quantite: number;
  commentaire?: string | null;
  detailsJson: string;
}

interface DetailsLigne {
  options?: { nom: string }[];
  supplements?: { nom: string }[];
  composants?: { produitId?: number; libelle: string; options?: { nom: string }[] }[];
}

function lireDetails(json: string): DetailsLigne {
  try {
    const d = JSON.parse(json || '{}');
    return d && typeof d === 'object' ? (d as DetailsLigne) : {};
  } catch {
    return {};
  }
}

/**
 * Répartit les lignes d'un ticket entre les postes de préparation.
 * - un produit simple va au poste de sa catégorie (ou nulle part : boissons, desserts…) ;
 * - une formule est éclatée : chaque composant va au poste de sa propre catégorie ;
 *   les suppléments de la formule suivent son premier composant préparé.
 * Les postes sans article n'apparaissent pas dans le résultat.
 */
export function repartirParPoste(
  lignes: LignePourPreparation[],
  posteDuProduit: (produitId: number) => Poste | null,
): Map<Poste, ArticlePreparation[]> {
  const res = new Map<Poste, ArticlePreparation[]>();
  const ajouter = (poste: Poste, a: ArticlePreparation) => {
    const liste = res.get(poste) ?? [];
    liste.push(a);
    res.set(poste, liste);
  };
  for (const l of lignes) {
    if (l.quantite <= 0) continue;
    const d = lireDetails(l.detailsJson);
    const supplements = (d.supplements ?? []).map((s) => `+ ${s.nom}`);
    const commentaire = l.commentaire?.trim() || null;
    if (d.composants?.length) {
      let supplementsPlaces = false;
      for (const c of d.composants) {
        const poste = c.produitId != null ? posteDuProduit(c.produitId) : null;
        if (!poste) continue;
        const details = (c.options ?? []).map((o) => o.nom);
        if (!supplementsPlaces) {
          details.push(...supplements);
          supplementsPlaces = true;
        }
        ajouter(poste, { libelle: c.libelle, quantite: l.quantite, details, commentaire, formule: l.libelle });
      }
      continue;
    }
    const poste = posteDuProduit(l.produitId);
    if (!poste) continue;
    ajouter(poste, {
      libelle: l.libelle,
      quantite: l.quantite,
      details: [...(d.options ?? []).map((o) => o.nom), ...supplements],
      commentaire,
      formule: null,
    });
  }
  return res;
}

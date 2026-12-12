import { calculerTicket, tauxPourMode, type LigneSaisie, type ModeConso, type Remise } from '@gustosys/shared';
import type { ProduitCatalogue } from '../../lib/types';

export interface OptionChoisie {
  groupeId: number;
  choixId: number;
  nom: string;
}

export interface ComposantChoisi {
  etapeId: number;
  etape: string;
  produitId: number;
  nom: string;
  options: OptionChoisie[];
}

export interface LignePanier {
  cle: string;
  produitId: number;
  nom: string;
  quantite: number;
  supplements: { id: number; nom: string; prixTtcCents: number }[];
  options: OptionChoisie[];
  composants: ComposantChoisi[];
  commentaire: string;
}

export interface Panier {
  uuid: string;
  modeConso: ModeConso;
  lignes: LignePanier[];
  remise: Remise | null;
  jetonRemise?: string;
  valideurRemise?: string;
  libelleAttente?: string;
}

let compteur = 0;
export const nouvelleCle = () => `l${Date.now().toString(36)}${(compteur++).toString(36)}`;

/** Lignes au format du calcul partagé (même calcul que le serveur, utilisable hors ligne). */
export function versSaisie(lignes: LignePanier[], produits: Map<number, ProduitCatalogue>, mode: ModeConso): LigneSaisie[] {
  return lignes.flatMap((l) => {
    const p = produits.get(l.produitId);
    if (!p) return [];
    return [{
      cle: l.cle,
      produitId: p.id,
      libelle: p.nom,
      quantite: l.quantite,
      prixBaseTtcCents: p.prixTtcCents,
      tauxBp: tauxPourMode(p, mode),
      supplements: l.supplements.map((s) => ({ supplementId: s.id, nom: s.nom, prixTtcCents: s.prixTtcCents })),
      composants: p.estFormule
        ? l.composants.map((c) => {
            const cp = produits.get(c.produitId)!;
            return { etapeId: c.etapeId, produitId: c.produitId, libelle: c.nom, prixReferenceTtcCents: cp?.prixTtcCents ?? 0, tauxBp: cp ? tauxPourMode(cp, mode) : 1000 };
          })
        : undefined,
      commentaire: l.commentaire || undefined,
    }];
  });
}

export function totaux(panier: Panier, produits: Map<number, ProduitCatalogue>) {
  if (panier.lignes.length === 0) return null;
  try {
    return calculerTicket(versSaisie(panier.lignes, produits, panier.modeConso), panier.remise);
  } catch {
    return null;
  }
}

/** Corps de la requête de vente envoyé à l'API. */
export function corpsVente(panier: Panier) {
  return {
    clientUuid: panier.uuid,
    modeConso: panier.modeConso,
    lignes: panier.lignes.map((l) => ({
      cle: l.cle,
      produitId: l.produitId,
      quantite: l.quantite,
      supplementIds: l.supplements.map((s) => s.id),
      options: l.options.map((o) => ({ groupeId: o.groupeId, choixId: o.choixId })),
      composants: l.composants.map((c) => ({ etapeId: c.etapeId, produitId: c.produitId, options: c.options.map((o) => ({ groupeId: o.groupeId, choixId: o.choixId })) })),
      commentaire: l.commentaire || null,
    })),
    remise: panier.remise,
    jetonValidation: panier.jetonRemise,
  };
}

export function detailLigne(l: LignePanier): string[] {
  const d: string[] = [];
  if (l.options.length) d.push(l.options.map((o) => o.nom).join(', '));
  for (const c of l.composants) d.push(`${c.nom}${c.options.length ? ` (${c.options.map((o) => o.nom).join(', ')})` : ''}`);
  for (const s of l.supplements) d.push(`+ ${s.nom}`);
  if (l.commentaire) d.push(`« ${l.commentaire} »`);
  return d;
}

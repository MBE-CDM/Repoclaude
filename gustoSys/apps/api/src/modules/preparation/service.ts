import { estPoste, repartirParPoste, transitionPermise, type LignePourPreparation, type Poste, type StatutBon } from '@gustosys/shared';
import type { Prisma } from '@prisma/client';
import { prisma, type Tx } from '../../db';
import { HttpError } from '../../lib/erreurs';

/** Catalogue minimal nécessaire pour router les produits vers les postes. */
export interface RoutagePostes {
  produits: { id: number; categorieId: number }[];
  categories: { id: number; poste: string | null }[];
}

export function posteDuProduitDepuis(cat: RoutagePostes): (produitId: number) => Poste | null {
  const posteCategorie = new Map(cat.categories.map((c) => [c.id, estPoste(c.poste) ? c.poste : null]));
  const categorieProduit = new Map(cat.produits.map((p) => [p.id, p.categorieId]));
  return (produitId) => posteCategorie.get(categorieProduit.get(produitId) ?? -1) ?? null;
}

/** Crée un bon par poste concerné par le ticket, dans la transaction de la vente. */
export async function creerBons(
  tx: Tx,
  ticket: { id: number; dateJour: string; numeroJour: number; modeConso: string },
  serveurNom: string,
  lignes: LignePourPreparation[],
  cat: RoutagePostes,
) {
  const repartition = repartirParPoste(lignes, posteDuProduitDepuis(cat));
  for (const [poste, articles] of repartition) {
    await tx.bonPreparation.create({
      data: {
        ticketId: ticket.id, poste, dateJour: ticket.dateJour, numeroJour: ticket.numeroJour, modeConso: ticket.modeConso,
        serveurNom, articles: articles as unknown as Prisma.InputJsonValue,
      },
    });
  }
  return repartition.size;
}

/** Signale l'annulation d'un ticket sur les écrans de préparation (le bon reste visible jusqu'à « Vu »). */
export async function annulerBons(tx: Tx, ticketId: number) {
  await tx.bonPreparation.updateMany({ where: { ticketId, statut: { not: 'REMIS' } }, data: { annule: true } });
}

/** Les commandes à afficher sur un écran : en cours, plus celles remises depuis peu (rappel). */
export async function bonsDuPoste(poste: Poste, maintenant = new Date()) {
  const depuis = new Date(maintenant.getTime() - 18 * 3600_000);
  const rappel = new Date(maintenant.getTime() - 15 * 60_000);
  const [actifs, remis] = await Promise.all([
    prisma.bonPreparation.findMany({ where: { poste, statut: { not: 'REMIS' }, creeAt: { gte: depuis } }, orderBy: { creeAt: 'asc' } }),
    prisma.bonPreparation.findMany({ where: { poste, statut: 'REMIS', remisAt: { gte: rappel } }, orderBy: { remisAt: 'desc' }, take: 8 }),
  ]);
  return { actifs, remis, maintenant: maintenant.toISOString() };
}

const HORODATAGE: Partial<Record<StatutBon, 'demarreAt' | 'pretAt' | 'remisAt'>> = { EN_COURS: 'demarreAt', PRET: 'pretAt', REMIS: 'remisAt' };

/**
 * Fait avancer (ou reculer d'un cran) un bon. `de` est le statut affiché à l'écran :
 * si un autre écran l'a déjà changé, la demande est refusée (409) au lieu d'écraser.
 */
export async function changerStatut(id: number, de: StatutBon, vers: StatutBon) {
  const bon = await prisma.bonPreparation.findUnique({ where: { id } });
  if (!bon) throw new HttpError(404, 'Commande introuvable');
  // Une commande annulée ne peut que disparaître de l'écran (« Vu »).
  if (bon.annule && vers !== 'REMIS') throw new HttpError(409, 'Commande annulée en caisse');
  if (!bon.annule && !transitionPermise(de, vers)) throw new HttpError(400, 'Changement de statut impossible');
  const champ = HORODATAGE[vers];
  const data: Prisma.BonPreparationUpdateManyMutationInput = { statut: vers };
  if (champ) data[champ] = new Date();
  // En revenant en arrière, on efface l'horodatage de l'étape annulée.
  const annulee = HORODATAGE[de];
  if (!bon.annule && annulee && STATUT_INDEX[vers] < STATUT_INDEX[de]) data[annulee] = null;
  const r = await prisma.bonPreparation.updateMany({ where: { id, statut: de }, data });
  if (r.count === 0) throw new HttpError(409, 'Cette commande a déjà été mise à jour sur un autre écran');
  return prisma.bonPreparation.findUniqueOrThrow({ where: { id } });
}

const STATUT_INDEX: Record<StatutBon, number> = { A_PREPARER: 0, EN_COURS: 1, PRET: 2, REMIS: 3 };

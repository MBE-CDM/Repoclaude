import { coutMatiere, divArrondi, quantiteSuggeree, statutIngredient, type TypeMouvement } from '@gustosys/shared';
import { prisma, type Tx } from '../../db';
import { catalogueComplet } from '../admin/catalogue';

/** Applique un mouvement de stock et l'historise (stock avant/après). */
export async function mouvementStock(
  tx: Tx,
  m: { ingredientId: number; deltaMilli: number; type: TypeMouvement; utilisateurId: number; motif?: string | null; ticketId?: number | null; prixUnitaireHtCents?: number | null },
) {
  const ing = await tx.ingredient.findUniqueOrThrow({ where: { id: m.ingredientId } });
  const apres = ing.stockMilli + m.deltaMilli;
  await tx.ingredient.update({ where: { id: ing.id }, data: { stockMilli: apres } });
  return tx.mouvementStock.create({
    data: {
      ingredientId: ing.id,
      type: m.type,
      quantiteMilli: m.deltaMilli,
      stockAvantMilli: ing.stockMilli,
      stockApresMilli: apres,
      motif: m.motif ?? null,
      ticketId: m.ticketId ?? null,
      prixUnitaireHtCents: m.prixUnitaireHtCents ?? null,
      utilisateurId: m.utilisateurId,
    },
  });
}

export async function ingredientsAvecStatut() {
  const liste = await prisma.ingredient.findMany({ include: { fournisseur: true }, orderBy: { nom: 'asc' } });
  const maintenant = new Date();
  return liste.map((i) => ({
    ...i,
    valeurStockHtCents: Math.max(0, coutMatiere([{ quantiteMilli: i.stockMilli, prixUnitaireHtCents: i.prixAchatHtCents }])),
    statut: statutIngredient(i, maintenant),
  }));
}

export async function alertes() {
  const ings = await ingredientsAvecStatut();
  const { produits } = await catalogueComplet();
  const actifs = ings.filter((i) => i.actif);
  const rupture = actifs.filter((i) => i.statut.niveau === 'RUPTURE');
  const bas = actifs.filter((i) => i.statut.niveau === 'BAS');
  const dlc = actifs.filter((i) => i.statut.dlcProche || i.statut.dlcDepassee);
  const indisponibles = produits.filter((p) => p.actif && (!p.disponibleSurPlace || !p.disponibleEmporter));
  const resume = (i: (typeof ings)[number]) => ({ id: i.id, nom: i.nom, unite: i.unite, stockMilli: i.stockMilli, seuilMilli: i.seuilMilli, dlc: i.dlc, statut: i.statut });
  return {
    total: rupture.length + bas.length + dlc.length,
    rupture: rupture.map(resume),
    bas: bas.map(resume),
    dlc: dlc.map(resume),
    produitsIndisponibles: indisponibles.map((p) => ({ id: p.id, nom: p.nom, surPlace: p.disponibleSurPlace, emporter: p.disponibleEmporter })),
  };
}

export async function listeCourses() {
  const ings = await ingredientsAvecStatut();
  const lignes = ings
    .filter((i) => i.actif && i.stockMilli <= i.seuilMilli)
    .map((i) => {
      const q = quantiteSuggeree(i.stockMilli, i.seuilMilli);
      // Les pièces sont commandées à l'unité entière.
      const qArrondie = i.unite === 'PIECE' ? Math.ceil(q / 1000) * 1000 : q;
      return {
        ingredientId: i.id,
        nom: i.nom,
        unite: i.unite,
        stockMilli: i.stockMilli,
        seuilMilli: i.seuilMilli,
        quantiteSuggereeMilli: qArrondie,
        prixUnitaireHtCents: i.prixAchatHtCents,
        coutEstimeHtCents: divArrondi(qArrondie * i.prixAchatHtCents, 1000),
        fournisseur: i.fournisseur ? { id: i.fournisseur.id, nom: i.fournisseur.nom, telephone: i.fournisseur.telephone, email: i.fournisseur.email } : null,
        niveau: i.statut.niveau,
      };
    });
  const parFournisseur = new Map<string, typeof lignes>();
  for (const l of lignes) {
    const cle = l.fournisseur?.nom ?? 'Sans fournisseur';
    parFournisseur.set(cle, [...(parFournisseur.get(cle) ?? []), l]);
  }
  return {
    lignes,
    totalEstimeHtCents: lignes.reduce((s, l) => s + l.coutEstimeHtCents, 0),
    parFournisseur: [...parFournisseur.entries()].map(([fournisseur, ls]) => ({ fournisseur, lignes: ls, totalHtCents: ls.reduce((s, l) => s + l.coutEstimeHtCents, 0) })),
  };
}

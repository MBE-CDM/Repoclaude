import { coutMatiere, indicateursMarge, produitDisponible } from '@gustosys/shared';
import { prisma } from '../../db';

const includeProduit = {
  categorie: true,
  recette: { include: { ingredient: true } },
  supplements: { include: { supplement: { include: { ingredient: true } } } },
  groupesOptions: { include: { groupe: { include: { choix: { where: { actif: true }, include: { ingredient: true } } } } } },
  etapesFormule: { orderBy: { ordre: 'asc' as const }, include: { produits: { include: { produit: true } } } },
};

type ProduitBrut = NonNullable<Awaited<ReturnType<typeof chargerProduit>>>;

function chargerProduit(pid: number) {
  return prisma.produit.findUnique({ where: { id: pid }, include: includeProduit });
}

/** Coût matière d'une unité « standard » : recette de base (+ 1er choix de chaque option, × nb choix). */
export function coutProduit(p: ProduitBrut, mode: 'SUR_PLACE' | 'EMPORTER' = 'EMPORTER', parId?: Map<number, ProduitBrut>): number {
  if (p.estFormule && parId) {
    // Formule : coût moyen du premier produit de chaque étape.
    return p.etapesFormule.reduce((s, e) => {
      const premier = e.produits[0] && parId.get(e.produits[0].produitId);
      return s + (premier ? coutProduit(premier, mode) : 0);
    }, 0);
  }
  const lignes = p.recette
    .filter((r) => !(r.emporterSeulement && mode === 'SUR_PLACE'))
    .map((r) => ({ quantiteMilli: r.quantiteMilli, prixUnitaireHtCents: r.ingredient.prixAchatHtCents }));
  for (const g of p.groupesOptions) {
    const choix = g.groupe.choix.filter((c) => c.ingredient);
    if (!choix.length) continue;
    // Moyenne des choix possibles (le client choisit librement).
    const moyenne = choix.reduce((s, c) => s + c.quantiteMilli * c.ingredient!.prixAchatHtCents, 0) / choix.length;
    lignes.push({ quantiteMilli: Math.round(moyenne * g.nbChoix), prixUnitaireHtCents: 1 });
  }
  return coutMatiere(lignes);
}

export async function catalogueComplet() {
  const [categories, produits, ingredients, etab] = await Promise.all([
    prisma.categorie.findMany({ orderBy: { ordre: 'asc' } }),
    prisma.produit.findMany({ include: includeProduit, orderBy: [{ ordre: 'asc' }, { nom: 'asc' }] }),
    prisma.ingredient.findMany({ select: { id: true, stockMilli: true } }),
    prisma.etablissement.findUnique({ where: { id: 1 } }),
  ]);
  const stocks = new Map(ingredients.map((i) => [i.id, i.stockMilli]));
  const parId = new Map(produits.map((p) => [p.id, p]));
  const cible = etab?.foodCostCibleBp ?? 3000;
  const alerte = etab?.foodCostAlerteBp ?? 3500;

  const dispo = (p: ProduitBrut, mode: 'SUR_PLACE' | 'EMPORTER'): boolean => {
    if (!p.actif) return false;
    if (p.estFormule) return p.etapesFormule.every((e) => e.produits.some((ep) => { const c = parId.get(ep.produitId); return c ? dispo(c, mode) : false; }));
    const recetteOk = produitDisponible(p.recette.map((r) => ({ ingredientId: r.ingredientId, quantiteMilli: r.quantiteMilli, emporterSeulement: r.emporterSeulement })), stocks, mode);
    const optionsOk = p.groupesOptions.every((g) => g.groupe.choix.some((c) => !c.ingredientId || (stocks.get(c.ingredientId) ?? 0) >= c.quantiteMilli));
    return recetteOk && optionsOk;
  };

  return {
    categories,
    stocks: Object.fromEntries(stocks),
    produits: produits.map((p) => {
      const cout = coutProduit(p, 'EMPORTER', parId);
      return {
        ...formaterProduit(p),
        disponibleSurPlace: dispo(p, 'SUR_PLACE'),
        disponibleEmporter: dispo(p, 'EMPORTER'),
        coutMatiereCents: cout,
        marge: indicateursMarge({ prixTtcCents: p.prixTtcCents, tauxBp: p.tvaSurPlaceBp, coutMatiereCents: cout, foodCostCibleBp: cible, foodCostAlerteBp: alerte }),
      };
    }),
  };
}

export function formaterProduit(p: ProduitBrut) {
  return {
    id: p.id,
    nom: p.nom,
    categorieId: p.categorieId,
    categorie: p.categorie.nom,
    prixTtcCents: p.prixTtcCents,
    tvaSurPlaceBp: p.tvaSurPlaceBp,
    tvaEmporterBp: p.tvaEmporterBp,
    couleur: p.couleur ?? p.categorie.couleur,
    photoUrl: p.photoUrl,
    ordre: p.ordre,
    actif: p.actif,
    estFormule: p.estFormule,
    recette: p.recette.map((r) => ({
      ingredientId: r.ingredientId,
      nom: r.ingredient.nom,
      unite: r.ingredient.unite,
      quantiteMilli: r.quantiteMilli,
      emporterSeulement: r.emporterSeulement,
      prixUnitaireHtCents: r.ingredient.prixAchatHtCents,
    })),
    supplements: p.supplements.filter((s) => s.supplement.actif).map((s) => ({
      id: s.supplement.id,
      nom: s.supplement.nom,
      prixTtcCents: s.supplement.prixTtcCents,
      ingredientId: s.supplement.ingredientId,
      quantiteMilli: s.supplement.quantiteMilli,
      prixUnitaireHtCents: s.supplement.ingredient?.prixAchatHtCents ?? 0,
    })),
    groupesOptions: p.groupesOptions.map((g) => ({
      groupeId: g.groupeId,
      nom: g.groupe.nom,
      nbChoix: g.nbChoix,
      choix: g.groupe.choix.map((c) => ({ id: c.id, nom: c.nom, ingredientId: c.ingredientId, quantiteMilli: c.quantiteMilli, prixUnitaireHtCents: c.ingredient?.prixAchatHtCents ?? 0 })),
    })),
    etapes: p.etapesFormule.map((e) => ({ id: e.id, libelle: e.libelle, produitIds: e.produits.map((x) => x.produitId) })),
  };
}

export async function ficheProduit(pid: number) {
  const p = await chargerProduit(pid);
  return p ? formaterProduit(p) : null;
}

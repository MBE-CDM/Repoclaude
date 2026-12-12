import { Router } from 'express';
import { z } from 'zod';
import { TYPES_MOUVEMENT, UNITES, ajouterJours, debutJourParis, ecartInventaire, formatQuantite } from '@gustosys/shared';
import { prisma } from '../../db';
import { h, HttpError, nonTrouve } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { exiger, session } from '../../middleware/auth';
import { centsPositif, id, jour, milli, texte } from '../../lib/zod';
import { alertes, ingredientsAvecStatut, listeCourses, mouvementStock } from './service';

export const stockRoutes = Router();

stockRoutes.use(exiger('stockLecture'));

const schemaIngredient = z.object({
  nom: texte(80),
  unite: z.enum(UNITES),
  seuilMilli: milli.min(0),
  prixAchatHtCents: centsPositif,
  fournisseurId: z.number().int().positive().nullable().optional(),
  dlc: jour.nullable().optional().or(z.literal('').transform(() => null)),
  actif: z.boolean().default(true),
});

stockRoutes.get('/ingredients', h(async (_req, res) => res.json(await ingredientsAvecStatut())));
stockRoutes.get('/alertes', h(async (_req, res) => res.json(await alertes())));
stockRoutes.get('/courses', h(async (_req, res) => res.json(await listeCourses())));

stockRoutes.post('/ingredients', exiger('stockEcriture'), h(async (req, res) => {
  const d = schemaIngredient.extend({ stockMilli: milli.min(0).default(0) }).parse(req.body);
  const moi = session(req);
  const ing = await prisma.$transaction(async (tx) => {
    const ing = await tx.ingredient.create({ data: { ...d, stockMilli: 0 } });
    if (d.stockMilli) await mouvementStock(tx, { ingredientId: ing.id, deltaMilli: d.stockMilli, type: 'ENTREE', utilisateurId: moi.uid, motif: 'Stock initial', prixUnitaireHtCents: d.prixAchatHtCents });
    return ing;
  });
  res.status(201).json(ing);
}));

/** Le stock ne se modifie jamais directement : uniquement via entrées, pertes, inventaire et ventes. */
stockRoutes.put('/ingredients/:id', exiger('stockEcriture'), h(async (req, res) => {
  const iid = id.parse(req.params.id);
  const d = schemaIngredient.partial().parse(req.body);
  const avant = await prisma.ingredient.findUnique({ where: { id: iid } });
  if (!avant) throw nonTrouve('Ingrédient');
  const ing = await prisma.ingredient.update({ where: { id: iid }, data: d });
  if (d.prixAchatHtCents !== undefined && d.prixAchatHtCents !== avant.prixAchatHtCents) {
    await auditer('MODIF_PRIX', session(req).uid, `ingredient:${iid}`, { ingredient: avant.nom, ancienPrixHtCents: avant.prixAchatHtCents, nouveauPrixHtCents: d.prixAchatHtCents });
  }
  res.json(ing);
}));

stockRoutes.delete('/ingredients/:id', exiger('stockEcriture'), h(async (req, res) => {
  const iid = id.parse(req.params.id);
  const utilise = (await prisma.recetteLigne.count({ where: { ingredientId: iid } })) + (await prisma.mouvementStock.count({ where: { ingredientId: iid } }));
  if (utilise) {
    await prisma.ingredient.update({ where: { id: iid }, data: { actif: false } });
    return res.json({ desactive: true });
  }
  await prisma.ingredient.delete({ where: { id: iid } });
  res.status(204).end();
}));

// ───────────── Mouvements ─────────────

const schemaEntree = z.object({
  reference: z.string().trim().max(80).optional(),
  lignes: z.array(z.object({
    ingredientId: z.number().int().positive(),
    quantiteMilli: milli.positive('Quantité positive attendue'),
    prixUnitaireHtCents: centsPositif.optional(),
    dlc: jour.nullable().optional(),
  })).min(1),
});

stockRoutes.post('/entrees', exiger('stockEcriture'), h(async (req, res) => {
  const d = schemaEntree.parse(req.body);
  const moi = session(req);
  const mouvements = await prisma.$transaction(async (tx) => {
    const res = [];
    for (const l of d.lignes) {
      res.push(await mouvementStock(tx, { ingredientId: l.ingredientId, deltaMilli: l.quantiteMilli, type: 'ENTREE', utilisateurId: moi.uid, motif: d.reference ? `Livraison ${d.reference}` : 'Réception de livraison', prixUnitaireHtCents: l.prixUnitaireHtCents }));
      const maj: { prixAchatHtCents?: number; dlc?: string | null } = {};
      if (l.prixUnitaireHtCents !== undefined) maj.prixAchatHtCents = l.prixUnitaireHtCents;
      if (l.dlc !== undefined) maj.dlc = l.dlc;
      if (Object.keys(maj).length) await tx.ingredient.update({ where: { id: l.ingredientId }, data: maj });
    }
    return res;
  });
  await auditer('MOUVEMENT_STOCK', moi.uid, 'stock', { type: 'ENTREE', reference: d.reference, nbLignes: d.lignes.length });
  res.status(201).json(mouvements);
}));

const schemaPerte = z.object({
  ingredientId: z.number().int().positive(),
  quantiteMilli: milli.positive('Quantité positive attendue'),
  motif: texte(200),
});

stockRoutes.post('/pertes', exiger('stockEcriture'), h(async (req, res) => {
  const d = schemaPerte.parse(req.body);
  const moi = session(req);
  const m = await prisma.$transaction((tx) => mouvementStock(tx, { ingredientId: d.ingredientId, deltaMilli: -d.quantiteMilli, type: 'PERTE', utilisateurId: moi.uid, motif: d.motif }));
  await auditer('MOUVEMENT_STOCK', moi.uid, `ingredient:${d.ingredientId}`, { type: 'PERTE', quantiteMilli: d.quantiteMilli, motif: d.motif });
  res.status(201).json(m);
}));

const schemaInventaire = z.object({
  motif: z.string().trim().max(200).optional(),
  lignes: z.array(z.object({ ingredientId: z.number().int().positive(), compteMilli: milli.min(0) })).min(1),
});

stockRoutes.post('/inventaire', exiger('stockEcriture'), h(async (req, res) => {
  const d = schemaInventaire.parse(req.body);
  const moi = session(req);
  const ecarts = await prisma.$transaction(async (tx) => {
    const res = [];
    for (const l of d.lignes) {
      const ing = await tx.ingredient.findUniqueOrThrow({ where: { id: l.ingredientId } });
      const ecart = ecartInventaire(ing.stockMilli, l.compteMilli);
      if (ecart !== 0) {
        await mouvementStock(tx, { ingredientId: ing.id, deltaMilli: ecart, type: 'INVENTAIRE', utilisateurId: moi.uid, motif: d.motif || 'Inventaire' });
      }
      res.push({
        ingredientId: ing.id, nom: ing.nom, unite: ing.unite,
        theoriqueMilli: ing.stockMilli, compteMilli: l.compteMilli, ecartMilli: ecart,
        ecartValeurHtCents: Math.round((ecart * ing.prixAchatHtCents) / 1000),
        libelleEcart: formatQuantite(ecart, ing.unite as 'KG'),
      });
    }
    return res;
  });
  await auditer('MOUVEMENT_STOCK', moi.uid, 'stock', { type: 'INVENTAIRE', nbLignes: d.lignes.length, ecarts: ecarts.filter((e) => e.ecartMilli !== 0).length });
  res.status(201).json({ ecarts, valeurEcartTotalHtCents: ecarts.reduce((s, e) => s + e.ecartValeurHtCents, 0) });
}));

stockRoutes.get('/mouvements', h(async (req, res) => {
  const q = z.object({
    ingredientId: id.optional(),
    type: z.enum(TYPES_MOUVEMENT).optional(),
    du: jour.optional(),
    au: jour.optional(),
    limite: z.coerce.number().int().min(1).max(1000).default(200),
  }).parse(req.query);
  if (q.du && q.au && q.du > q.au) throw new HttpError(400, 'Période invalide');
  const mouvements = await prisma.mouvementStock.findMany({
    where: {
      ingredientId: q.ingredientId,
      type: q.type,
      createdAt: { gte: q.du ? debutJourParis(q.du) : undefined, lt: q.au ? debutJourParis(ajouterJours(q.au, 1)) : undefined },
    },
    include: { ingredient: { select: { nom: true, unite: true } }, utilisateur: { select: { nom: true } } },
    orderBy: { id: 'desc' },
    take: q.limite,
  });
  res.json(mouvements);
}));

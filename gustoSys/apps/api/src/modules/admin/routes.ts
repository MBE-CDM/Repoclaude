import { Router } from 'express';
import { z } from 'zod';
import { POSTES, ROLES, UNITES } from '@gustosys/shared';
import { prisma } from '../../db';
import { h, HttpError, nonTrouve } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { exiger, session } from '../../middleware/auth';
import { hacherPin } from '../auth/service';
import { centsPositif, couleur, id, milli, tauxBp, texte } from '../../lib/zod';
import { enregistrerFichier, supprimerFichier, uploader } from '../../lib/upload';
import { catalogueComplet, ficheProduit } from './catalogue';

export const adminRoutes = Router();

// ───────────── Utilisateurs (ADMIN) ─────────────

const schemaUtilisateur = z.object({
  nom: texte(60),
  role: z.enum(ROLES),
  actif: z.boolean().default(true),
  pin: z.string().regex(/^\d{4}$/, 'PIN à 4 chiffres').optional(),
});

adminRoutes.get(
  '/utilisateurs',
  exiger('utilisateurs'),
  h(async (_req, res) => {
    res.json(await prisma.utilisateur.findMany({ select: { id: true, nom: true, role: true, actif: true, createdAt: true }, orderBy: { nom: 'asc' } }));
  }),
);

adminRoutes.post(
  '/utilisateurs',
  exiger('utilisateurs'),
  h(async (req, res) => {
    const d = schemaUtilisateur.parse(req.body);
    if (!d.pin) throw new HttpError(400, 'Le PIN est obligatoire');
    const existe = await prisma.utilisateur.findUnique({ where: { pinHmac: hacherPin(d.pin) } });
    if (existe) throw new HttpError(409, 'Ce PIN est déjà utilisé par un autre compte');
    const u = await prisma.utilisateur.create({ data: { nom: d.nom, role: d.role, actif: d.actif, pinHmac: hacherPin(d.pin) } });
    await auditer('MODIF_UTILISATEUR', session(req).uid, `utilisateur:${u.id}`, { action: 'creation', nom: u.nom, role: u.role });
    res.status(201).json({ id: u.id, nom: u.nom, role: u.role, actif: u.actif });
  }),
);

adminRoutes.put(
  '/utilisateurs/:id',
  exiger('utilisateurs'),
  h(async (req, res) => {
    const uid = id.parse(req.params.id);
    const d = schemaUtilisateur.partial().parse(req.body);
    const moi = session(req);
    if (uid === moi.uid && (d.actif === false || (d.role && d.role !== 'ADMIN'))) {
      throw new HttpError(400, 'Vous ne pouvez pas vous retirer vos propres droits administrateur');
    }
    if (d.pin) {
      const existe = await prisma.utilisateur.findUnique({ where: { pinHmac: hacherPin(d.pin) } });
      if (existe && existe.id !== uid) throw new HttpError(409, 'Ce PIN est déjà utilisé par un autre compte');
    }
    const u = await prisma.utilisateur.update({
      where: { id: uid },
      data: { nom: d.nom, role: d.role, actif: d.actif, ...(d.pin ? { pinHmac: hacherPin(d.pin) } : {}) },
    });
    await auditer('MODIF_UTILISATEUR', moi.uid, `utilisateur:${uid}`, { ...d, pin: d.pin ? 'modifié' : undefined });
    res.json({ id: u.id, nom: u.nom, role: u.role, actif: u.actif });
  }),
);

adminRoutes.delete(
  '/utilisateurs/:id',
  exiger('utilisateurs'),
  h(async (req, res) => {
    const uid = id.parse(req.params.id);
    if (uid === session(req).uid) throw new HttpError(400, 'Impossible de supprimer votre propre compte');
    const nb = await prisma.ticket.count({ where: { serveurId: uid } });
    const audits = await prisma.journalAudit.count({ where: { utilisateurId: uid } });
    if (nb || audits) throw new HttpError(409, 'Ce compte a un historique : désactivez-le plutôt que de le supprimer');
    await prisma.utilisateur.delete({ where: { id: uid } });
    res.status(204).end();
  }),
);

// ───────────── Paramètres de l'établissement ─────────────

const schemaParametres = z.object({
  raisonSociale: texte(120),
  adresse: texte(200),
  codePostal: z.string().trim().regex(/^\d{5}$/, 'Code postal à 5 chiffres'),
  ville: texte(80),
  siret: z.string().trim().regex(/^\d{14}$/, 'SIRET à 14 chiffres'),
  tvaIntracom: z.string().trim().regex(/^FR[0-9A-Z]{2}\d{9}$/, 'N° de TVA au format FRXX999999999'),
  telephone: z.string().trim().max(30).nullable().optional(),
  piedTicket: z.string().max(300),
  plafondTitreRestoCents: centsPositif,
  foodCostCibleBp: tauxBp,
  foodCostAlerteBp: tauxBp,
  coefCibleCentiemes: z.number().int().min(100).max(1000),
  commissionLivraisonBp: tauxBp,
});

adminRoutes.get(
  '/parametres',
  h(async (_req, res) => {
    res.json(await prisma.etablissement.findUnique({ where: { id: 1 } }));
  }),
);

adminRoutes.put(
  '/parametres',
  exiger('parametres'),
  h(async (req, res) => {
    const d = schemaParametres.parse(req.body);
    const avant = await prisma.etablissement.findUnique({ where: { id: 1 } });
    const e = await prisma.etablissement.upsert({ where: { id: 1 }, update: d, create: { id: 1, ...d } });
    const modifs = Object.fromEntries(Object.entries(d).filter(([k, v]) => (avant as Record<string, unknown> | null)?.[k] !== v));
    await auditer('MODIF_PARAMETRES', session(req).uid, 'etablissement', modifs);
    res.json(e);
  }),
);

// ───────────── Catégories ─────────────

const schemaCategorie = z.object({ nom: texte(60), ordre: z.number().int().default(0), couleur: couleur.default('#F59E0B'), actif: z.boolean().default(true), poste: z.enum(POSTES).nullable().default(null) });

adminRoutes.get('/categories', h(async (_req, res) => res.json(await prisma.categorie.findMany({ orderBy: { ordre: 'asc' }, include: { _count: { select: { produits: true } } } }))));
adminRoutes.post('/categories', exiger('catalogue'), h(async (req, res) => res.status(201).json(await prisma.categorie.create({ data: schemaCategorie.parse(req.body) }))));
adminRoutes.put('/categories/:id', exiger('catalogue'), h(async (req, res) => res.json(await prisma.categorie.update({ where: { id: id.parse(req.params.id) }, data: schemaCategorie.partial().parse(req.body) }))));
adminRoutes.delete(
  '/categories/:id',
  exiger('catalogue'),
  h(async (req, res) => {
    const cid = id.parse(req.params.id);
    if (await prisma.produit.count({ where: { categorieId: cid } })) throw new HttpError(409, 'Cette catégorie contient des produits : désactivez-la ou déplacez-les');
    await prisma.categorie.delete({ where: { id: cid } });
    res.status(204).end();
  }),
);

// ───────────── Fournisseurs ─────────────

const schemaFournisseur = z.object({
  nom: texte(80),
  contact: z.string().trim().max(80).nullable().optional(),
  telephone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email('E-mail invalide').nullable().optional().or(z.literal('').transform(() => null)),
  actif: z.boolean().default(true),
});

adminRoutes.get('/fournisseurs', h(async (_req, res) => res.json(await prisma.fournisseur.findMany({ orderBy: { nom: 'asc' }, include: { _count: { select: { ingredients: true } } } }))));
adminRoutes.post('/fournisseurs', exiger('stockEcriture'), h(async (req, res) => res.status(201).json(await prisma.fournisseur.create({ data: schemaFournisseur.parse(req.body) }))));
adminRoutes.put('/fournisseurs/:id', exiger('stockEcriture'), h(async (req, res) => res.json(await prisma.fournisseur.update({ where: { id: id.parse(req.params.id) }, data: schemaFournisseur.partial().parse(req.body) }))));
adminRoutes.delete(
  '/fournisseurs/:id',
  exiger('stockEcriture'),
  h(async (req, res) => {
    const fid = id.parse(req.params.id);
    await prisma.ingredient.updateMany({ where: { fournisseurId: fid }, data: { fournisseurId: null } });
    await prisma.fournisseur.delete({ where: { id: fid } });
    res.status(204).end();
  }),
);

// ───────────── Suppléments & options ─────────────

const schemaSupplement = z.object({
  nom: texte(60),
  prixTtcCents: centsPositif,
  ingredientId: z.number().int().positive().nullable().optional(),
  quantiteMilli: milli.min(0).default(0),
  actif: z.boolean().default(true),
});

adminRoutes.get('/supplements', h(async (_req, res) => res.json(await prisma.supplement.findMany({ orderBy: { nom: 'asc' }, include: { ingredient: true } }))));
adminRoutes.post('/supplements', exiger('catalogue'), h(async (req, res) => res.status(201).json(await prisma.supplement.create({ data: schemaSupplement.parse(req.body) }))));
adminRoutes.put('/supplements/:id', exiger('catalogue'), h(async (req, res) => res.json(await prisma.supplement.update({ where: { id: id.parse(req.params.id) }, data: schemaSupplement.partial().parse(req.body) }))));
adminRoutes.delete('/supplements/:id', exiger('catalogue'), h(async (req, res) => {
  await prisma.supplement.delete({ where: { id: id.parse(req.params.id) } });
  res.status(204).end();
}));

const schemaGroupe = z.object({
  nom: texte(60),
  choix: z.array(z.object({ id: z.number().int().optional(), nom: texte(60), ingredientId: z.number().int().positive().nullable().optional(), quantiteMilli: milli.min(0).default(0), actif: z.boolean().default(true) })),
});

adminRoutes.get('/groupes-options', h(async (_req, res) => res.json(await prisma.groupeOption.findMany({ include: { choix: { include: { ingredient: true } } } }))));
adminRoutes.post('/groupes-options', exiger('catalogue'), h(async (req, res) => {
  const d = schemaGroupe.parse(req.body);
  res.status(201).json(await prisma.groupeOption.create({ data: { nom: d.nom, choix: { create: d.choix.map(({ id: _i, ...c }) => c) } }, include: { choix: true } }));
}));
adminRoutes.put('/groupes-options/:id', exiger('catalogue'), h(async (req, res) => {
  const gid = id.parse(req.params.id);
  const d = schemaGroupe.parse(req.body);
  const gardes = d.choix.filter((c) => c.id).map((c) => c.id!);
  await prisma.$transaction(async (tx) => {
    await tx.groupeOption.update({ where: { id: gid }, data: { nom: d.nom } });
    // Les choix retirés sont désactivés (ils peuvent figurer dans l'historique des tickets).
    await tx.optionChoix.updateMany({ where: { groupeId: gid, id: { notIn: gardes } }, data: { actif: false } });
    for (const { id: cid, ...c } of d.choix) {
      if (cid) await tx.optionChoix.update({ where: { id: cid }, data: c });
      else await tx.optionChoix.create({ data: { ...c, groupeId: gid } });
    }
  });
  res.json(await prisma.groupeOption.findUnique({ where: { id: gid }, include: { choix: true } }));
}));

// ───────────── Produits ─────────────

const schemaProduit = z.object({
  nom: texte(80),
  categorieId: z.number().int().positive(),
  prixTtcCents: centsPositif,
  tvaSurPlaceBp: tauxBp,
  tvaEmporterBp: tauxBp,
  couleur: couleur.nullable().optional(),
  photoUrl: z.string().max(300).nullable().optional(),
  ordre: z.number().int().default(0),
  actif: z.boolean().default(true),
  estFormule: z.boolean().default(false),
  recette: z.array(z.object({ ingredientId: z.number().int().positive(), quantiteMilli: milli.positive(), emporterSeulement: z.boolean().default(false) })).default([]),
  supplementIds: z.array(z.number().int().positive()).default([]),
  groupesOptions: z.array(z.object({ groupeId: z.number().int().positive(), nbChoix: z.number().int().min(1).max(5) })).default([]),
  etapes: z.array(z.object({ libelle: texte(60), produitIds: z.array(z.number().int().positive()).min(1) })).default([]),
});

adminRoutes.get('/catalogue', h(async (_req, res) => res.json(await catalogueComplet())));

adminRoutes.get('/produits/:id', h(async (req, res) => {
  const p = await ficheProduit(id.parse(req.params.id));
  if (!p) throw nonTrouve('Produit');
  res.json(p);
}));

async function ecrireRelationsProduit(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], pid: number, d: z.infer<typeof schemaProduit>) {
  const ids = new Set<number>();
  for (const r of d.recette) {
    if (ids.has(r.ingredientId)) throw new HttpError(400, 'Un ingrédient apparaît deux fois dans la recette');
    ids.add(r.ingredientId);
  }
  await tx.recetteLigne.deleteMany({ where: { produitId: pid } });
  await tx.produitSupplement.deleteMany({ where: { produitId: pid } });
  await tx.produitGroupeOption.deleteMany({ where: { produitId: pid } });
  await tx.formuleEtape.deleteMany({ where: { formuleId: pid } });
  if (d.recette.length) await tx.recetteLigne.createMany({ data: d.recette.map((r) => ({ ...r, produitId: pid })) });
  if (d.supplementIds.length) await tx.produitSupplement.createMany({ data: [...new Set(d.supplementIds)].map((supplementId) => ({ produitId: pid, supplementId })) });
  if (d.groupesOptions.length) await tx.produitGroupeOption.createMany({ data: d.groupesOptions.map((g) => ({ ...g, produitId: pid })) });
  if (d.estFormule) {
    for (const [ordre, e] of d.etapes.entries()) {
      await tx.formuleEtape.create({ data: { formuleId: pid, libelle: e.libelle, ordre, produits: { create: e.produitIds.map((produitId) => ({ produitId })) } } });
    }
  }
}

adminRoutes.post('/produits', exiger('catalogue'), h(async (req, res) => {
  const d = schemaProduit.parse(req.body);
  if (d.estFormule && d.etapes.length === 0) throw new HttpError(400, 'Une formule doit comporter au moins une étape');
  const { recette: _r, supplementIds: _s, groupesOptions: _g, etapes: _e, ...champs } = d;
  const p = await prisma.$transaction(async (tx) => {
    const p = await tx.produit.create({ data: champs });
    await ecrireRelationsProduit(tx, p.id, d);
    return p;
  });
  await auditer('MODIF_PRODUIT', session(req).uid, `produit:${p.id}`, { action: 'creation', nom: p.nom, prixTtcCents: p.prixTtcCents });
  res.status(201).json(await ficheProduit(p.id));
}));

adminRoutes.put('/produits/:id', exiger('catalogue'), h(async (req, res) => {
  const pid = id.parse(req.params.id);
  const d = schemaProduit.parse(req.body);
  if (d.estFormule && d.etapes.length === 0) throw new HttpError(400, 'Une formule doit comporter au moins une étape');
  const avant = await prisma.produit.findUnique({ where: { id: pid } });
  if (!avant) throw nonTrouve('Produit');
  const moi = session(req);
  const { recette: _r, supplementIds: _s, groupesOptions: _g, etapes: _e, ...champs } = d;
  await prisma.$transaction(async (tx) => {
    await tx.produit.update({ where: { id: pid }, data: champs });
    await ecrireRelationsProduit(tx, pid, d);
    if (avant.prixTtcCents !== d.prixTtcCents) {
      await tx.historiquePrix.create({ data: { produitId: pid, ancienCents: avant.prixTtcCents, nouveauCents: d.prixTtcCents, utilisateurId: moi.uid } });
    }
  });
  if (avant.prixTtcCents !== d.prixTtcCents || avant.tvaSurPlaceBp !== d.tvaSurPlaceBp || avant.tvaEmporterBp !== d.tvaEmporterBp) {
    await auditer('MODIF_PRIX', moi.uid, `produit:${pid}`, {
      produit: avant.nom,
      ancienPrixCents: avant.prixTtcCents, nouveauPrixCents: d.prixTtcCents,
      ancienneTva: [avant.tvaSurPlaceBp, avant.tvaEmporterBp], nouvelleTva: [d.tvaSurPlaceBp, d.tvaEmporterBp],
    });
  } else {
    await auditer('MODIF_PRODUIT', moi.uid, `produit:${pid}`, { nom: d.nom });
  }
  res.json(await ficheProduit(pid));
}));

adminRoutes.delete('/produits/:id', exiger('catalogue'), h(async (req, res) => {
  const pid = id.parse(req.params.id);
  const vendu = await prisma.ligneTicket.count({ where: { produitId: pid } });
  const dansFormule = await prisma.formuleEtapeProduit.count({ where: { produitId: pid } });
  if (vendu || dansFormule) {
    // Un produit déjà vendu reste en base pour l'historique : on le désactive.
    await prisma.produit.update({ where: { id: pid }, data: { actif: false } });
    await auditer('MODIF_PRODUIT', session(req).uid, `produit:${pid}`, { action: 'desactivation' });
    return res.json({ desactive: true });
  }
  await prisma.produit.delete({ where: { id: pid } });
  await auditer('MODIF_PRODUIT', session(req).uid, `produit:${pid}`, { action: 'suppression' });
  res.status(204).end();
}));

adminRoutes.post('/produits/:id/photo', exiger('catalogue'), uploader(true).single('photo'), h(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Aucun fichier reçu');
  const pid = id.parse(req.params.id);
  const avant = await prisma.produit.findUniqueOrThrow({ where: { id: pid } });
  const nom = await enregistrerFichier(req.file, 'PRODUIT');
  const p = await prisma.produit.update({ where: { id: pid }, data: { photoUrl: `/api/fichiers/produits/${nom}` } });
  if (avant.photoUrl?.startsWith('/api/fichiers/produits/')) await supprimerFichier(avant.photoUrl.split('/').pop());
  res.json({ photoUrl: p.photoUrl });
}));

export const UNITES_VALIDES = UNITES;

import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { CATEGORIES_CHARGE, PERIODICITES } from '@gustosys/shared';
import { config } from '../../config';
import { prisma } from '../../db';
import { h, HttpError } from '../../lib/erreurs';
import { exiger } from '../../middleware/auth';
import { centsPositif, id, jour, tauxBp, texte } from '../../lib/zod';
import { uploader } from '../../lib/upload';
import { chargesPeriode } from './service';

export const chargesRoutes = Router();
chargesRoutes.use(exiger('charges'));

const schemaCharge = z.object({
  libelle: texte(120),
  categorie: z.enum(CATEGORIES_CHARGE),
  nature: z.enum(['FIXE', 'VARIABLE']),
  montantHtCents: centsPositif,
  tauxTvaBp: tauxBp,
  pourcentCaBp: tauxBp.nullable().optional(),
  baseCa: z.enum(['LIVRAISON', 'TOTAL']).nullable().optional(),
  date: jour,
  dateFin: jour.nullable().optional(),
  periodicite: z.enum(PERIODICITES),
}).refine((c) => !c.dateFin || c.dateFin >= c.date, { message: 'La date de fin précède la date de début', path: ['dateFin'] })
  .refine((c) => c.montantHtCents > 0 || (c.pourcentCaBp ?? 0) > 0, { message: 'Indiquez un montant ou un pourcentage du CA', path: ['montantHtCents'] });

chargesRoutes.get('/', h(async (_req, res) => res.json(await prisma.charge.findMany({ orderBy: [{ nature: 'asc' }, { categorie: 'asc' }, { date: 'desc' }] }))));
chargesRoutes.post('/', h(async (req, res) => res.status(201).json(await prisma.charge.create({ data: schemaCharge.parse(req.body) }))));
chargesRoutes.put('/:id', h(async (req, res) => res.json(await prisma.charge.update({ where: { id: id.parse(req.params.id) }, data: schemaCharge.parse(req.body) }))));
chargesRoutes.delete('/:id', h(async (req, res) => {
  const c = await prisma.charge.delete({ where: { id: id.parse(req.params.id) } });
  if (c.justificatif) fs.rmSync(path.join(config.dossierUploads, 'justificatifs', path.basename(c.justificatif)), { force: true });
  res.status(204).end();
}));

chargesRoutes.post('/:id/justificatif', uploader('justificatifs').single('fichier'), h(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Aucun fichier reçu');
  const cid = id.parse(req.params.id);
  const avant = await prisma.charge.findUnique({ where: { id: cid } });
  if (avant?.justificatif) fs.rmSync(path.join(config.dossierUploads, 'justificatifs', path.basename(avant.justificatif)), { force: true });
  res.json(await prisma.charge.update({ where: { id: cid }, data: { justificatif: req.file.filename } }));
}));

/** Vue mensuelle d'une année et vue annuelle par catégorie. */
chargesRoutes.get('/synthese', h(async (req, res) => {
  const { annee } = z.object({ annee: z.string().regex(/^\d{4}$/).default(String(new Date().getFullYear())) }).parse(req.query);
  res.json({ annee, ...(await chargesPeriode(`${annee}-01-01`, `${annee}-12-31`)) });
}));

chargesRoutes.get('/periode', h(async (req, res) => {
  const q = z.object({ du: jour, au: jour }).parse(req.query);
  res.json(await chargesPeriode(q.du, q.au));
}));

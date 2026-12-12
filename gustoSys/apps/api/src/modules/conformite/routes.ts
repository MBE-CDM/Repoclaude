import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { ACTIONS_AUDIT } from '@gustosys/shared';
import { config } from '../../config';
import { prisma } from '../../db';
import { h, HttpError } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { exiger, session } from '../../middleware/auth';
import { jour } from '../../lib/zod';
import { creerArchive, verifierArchive, verifierIntegrite } from './service';

export const conformiteRoutes = Router();
conformiteRoutes.use(exiger('conformite'));

conformiteRoutes.get('/verifier', h(async (_req, res) => res.json(await verifierIntegrite())));

conformiteRoutes.get('/audit', h(async (req, res) => {
  const q = z.object({ action: z.enum(ACTIONS_AUDIT).optional(), limite: z.coerce.number().int().min(1).max(1000).default(200) }).parse(req.query);
  const l = await prisma.journalAudit.findMany({ where: { action: q.action }, include: { utilisateur: { select: { nom: true } } }, orderBy: { sequence: 'desc' }, take: q.limite });
  res.json(l.map(({ detailsJson, ...a }) => ({ ...a, details: JSON.parse(detailsJson) })));
}));

conformiteRoutes.get('/archives', h(async (_req, res) => res.json(await prisma.archiveExport.findMany({ orderBy: { id: 'desc' } }))));

conformiteRoutes.post('/archives', h(async (req, res) => {
  const { du, au } = z.object({ du: jour, au: jour }).parse(req.body);
  if (du > au) throw new HttpError(400, 'Période invalide');
  const r = await creerArchive(du, au, session(req).uid);
  await auditer('EXPORT', session(req).uid, `archive:${r.archive.id}`, { du, au, empreinte: r.archive.sha256 });
  res.status(201).json(r);
}));

conformiteRoutes.get('/archives/:base/verifier', h(async (req, res) => {
  const base = String(req.params.base);
  if (!/^archive_[\d-]+_[\d-]+_\d+$/.test(base)) throw new HttpError(400, 'Nom d’archive invalide');
  res.json(verifierArchive(base));
}));

conformiteRoutes.get('/archives/fichier/:nom', h(async (req, res) => {
  const nom = path.basename(String(req.params.nom));
  const chemin = path.join(config.dossierArchives, nom);
  if (!fs.existsSync(chemin)) throw new HttpError(404, 'Fichier introuvable');
  res.download(chemin);
}));

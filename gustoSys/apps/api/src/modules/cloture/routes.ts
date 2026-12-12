import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db';
import { h, HttpError, nonTrouve } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { sequentiel } from '../../lib/verrou';
import { exiger, session } from '../../middleware/auth';
import { centsPositif, id } from '../../lib/zod';
import { sessionOuverte } from '../caisse/service';
import { cloturePeriodeManuelle } from './manuel';
import { clotureJournaliere, synthese } from './service';

export const clotureRoutes = Router();
clotureRoutes.use(exiger('cloture'));

/** Rapport X : lecture intermédiaire, sans clôture. */
clotureRoutes.get('/x', h(async (_req, res) => {
  const s = await sessionOuverte();
  if (!s) throw new HttpError(409, 'Aucune caisse ouverte');
  const syn = await synthese({ sessionCaisseId: s.id });
  res.json({ session: s, synthese: syn, especesTheoriquesCents: s.fondCaisseCents + syn.especesEncaisseesCents });
}));

clotureRoutes.post('/z', h(async (req, res) => {
  const { especesCompteesCents } = z.object({ especesCompteesCents: centsPositif }).parse(req.body);
  const r = await clotureJournaliere(especesCompteesCents, session(req).uid);
  res.status(201).json(r);
}));

clotureRoutes.post('/periode', h(async (req, res) => {
  const d = z.object({ type: z.enum(['MOIS', 'ANNEE']), periode: z.string().regex(/^\d{4}(-\d{2})?$/) }).parse(req.body);
  const c = await sequentiel('chaine', () => prisma.$transaction((tx) => cloturePeriodeManuelle(tx, d.type, d.periode, session(req).uid)));
  res.status(201).json(c);
}));

clotureRoutes.get('/', h(async (req, res) => {
  const q = z.object({ type: z.enum(['JOUR', 'MOIS', 'ANNEE']).optional() }).parse(req.query);
  const l = await prisma.cloture.findMany({ where: { type: q.type }, orderBy: { sequence: 'desc' }, take: 400 });
  res.json(l.map(({ detailsJson, ...c }) => ({ ...c, details: JSON.parse(detailsJson) })));
}));

clotureRoutes.get('/:id', h(async (req, res) => {
  const c = await prisma.cloture.findUnique({ where: { id: id.parse(req.params.id) } });
  if (!c) throw nonTrouve('Clôture');
  await auditer('REIMPRESSION', session(req).uid, `cloture:${c.id}`, {});
  const { detailsJson, ...reste } = c;
  res.json({ cloture: { ...reste, details: JSON.parse(detailsJson) }, etablissement: await prisma.etablissement.findUnique({ where: { id: 1 } }) });
}));

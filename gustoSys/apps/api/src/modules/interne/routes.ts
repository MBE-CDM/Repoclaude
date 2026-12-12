import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../../config';
import { prisma } from '../../db';
import { h, HttpError } from '../../lib/erreurs';

/**
 * Initialisation unique d'une base de production vide avec le jeu de démonstration.
 * - désactivée si SEED_SECRET n'est pas défini (ou trop court) ;
 * - exige l'en-tête X-Seed-Secret ;
 * - sur une base non vide, refusée, sauf `{ "reinitialiser": true }` ET établissement de démonstration
 *   (SIRET fictif) : une base réelle ne peut jamais être effacée ;
 * - `{ "jours": n }` (1 à 30, 30 par défaut) : longueur de l'historique généré, pour tenir dans la
 *   durée maximale d'une fonction serverless quand la base est loin.
 */
export const interneRoutes = Router();

interneRoutes.post('/initialiser-demo', h(async (req, res) => {
  const attendu = config.seedSecret;
  const recu = String(req.get('x-seed-secret') ?? '');
  const ok = attendu.length >= 24 && recu.length === attendu.length && crypto.timingSafeEqual(Buffer.from(recu), Buffer.from(attendu));
  if (!ok) throw new HttpError(404, 'Route inconnue');
  const { seederDemo, SIRET_DEMO } = await import('../../seed/demo');
  const etab = await prisma.etablissement.findFirst({ select: { siret: true } });
  if (etab && !(req.body?.reinitialiser === true && etab.siret === SIRET_DEMO)) {
    throw new HttpError(409, 'Base déjà initialisée : opération refusée');
  }
  const jours = Number.isInteger(req.body?.jours) ? Math.min(30, Math.max(1, req.body.jours)) : 30;
  const journal: string[] = [];
  const resume = await seederDemo((m) => journal.push(m), { jours });
  res.status(201).json(resume);
}));

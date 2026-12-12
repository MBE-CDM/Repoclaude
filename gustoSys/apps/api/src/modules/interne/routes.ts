import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../../config';
import { prisma } from '../../db';
import { h, HttpError } from '../../lib/erreurs';

/**
 * Initialisation unique d'une base de production vide avec le jeu de démonstration.
 * - désactivée si SEED_SECRET n'est pas défini (ou trop court) ;
 * - exige l'en-tête X-Seed-Secret ;
 * - refusée dès que la base contient un établissement : elle ne peut jamais effacer de données.
 */
export const interneRoutes = Router();

interneRoutes.post('/initialiser-demo', h(async (req, res) => {
  const attendu = config.seedSecret;
  const recu = String(req.get('x-seed-secret') ?? '');
  const ok = attendu.length >= 24 && recu.length === attendu.length && crypto.timingSafeEqual(Buffer.from(recu), Buffer.from(attendu));
  if (!ok) throw new HttpError(404, 'Route inconnue');
  if ((await prisma.etablissement.count()) > 0) throw new HttpError(409, 'Base déjà initialisée : opération refusée');
  const { seederDemo } = await import('../../seed/demo');
  const journal: string[] = [];
  const resume = await seederDemo((m) => journal.push(m));
  res.status(201).json(resume);
}));

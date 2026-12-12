import { Router } from 'express';
import { z } from 'zod';
import { POSTES, STATUTS_BON } from '@gustosys/shared';
import { h } from '../../lib/erreurs';
import { id } from '../../lib/zod';
import { bonsDuPoste, changerStatut } from './service';

/** Écrans de préparation (pizzaiolo, sandwichs). Interrogés toutes les quelques secondes. */
export const preparationRoutes = Router();

preparationRoutes.get('/:poste', h(async (req, res) => {
  const poste = z.enum(POSTES).parse(String(req.params.poste).toUpperCase());
  res.set('Cache-Control', 'no-store');
  res.json(await bonsDuPoste(poste));
}));

preparationRoutes.post('/bons/:id/statut', h(async (req, res) => {
  const { de, vers } = z.object({ de: z.enum(STATUTS_BON), vers: z.enum(STATUTS_BON) }).parse(req.body);
  res.json(await changerStatut(id.parse(req.params.id), de, vers));
}));

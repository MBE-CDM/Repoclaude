import { Router } from 'express';
import { z } from 'zod';
import { ajouterJours, jourParis } from '@gustosys/shared';
import { h, HttpError } from '../../lib/erreurs';
import { exiger } from '../../middleware/auth';
import { jour } from '../../lib/zod';
import { margeGlobale, margesProduits } from './service';

export const margesRoutes = Router();
margesRoutes.use(exiger('statistiques'));

export function periode(q: unknown) {
  const auj = jourParis();
  const p = z.object({ du: jour.default(ajouterJours(auj, -29)), au: jour.default(auj) }).parse(q);
  if (p.du > p.au) throw new HttpError(400, 'Période invalide');
  return p;
}

margesRoutes.get('/produits', h(async (req, res) => {
  const { du, au } = periode(req.query);
  res.json(await margesProduits(du, au));
}));

margesRoutes.get('/global', h(async (req, res) => {
  const { du, au } = periode(req.query);
  res.json(await margeGlobale(du, au));
}));

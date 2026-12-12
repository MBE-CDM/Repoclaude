import { Router } from 'express';
import { z } from 'zod';
import { jourParis } from '@gustosys/shared';
import { h } from '../../lib/erreurs';
import { exiger } from '../../middleware/auth';
import { jour } from '../../lib/zod';
import { tableauDeBord } from './service';

export const dashboardRoutes = Router();
dashboardRoutes.use(exiger('statistiques'));

dashboardRoutes.get('/', h(async (req, res) => {
  const q = z.object({ jour: jour.optional() }).parse(req.query);
  res.json(await tableauDeBord(q.jour ?? jourParis()));
}));

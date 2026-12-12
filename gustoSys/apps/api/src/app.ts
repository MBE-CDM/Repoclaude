import express from 'express';
import cors from 'cors';
import compression from 'compression';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config';
import { gestionErreurs, h } from './lib/erreurs';
import { servirFichier } from './lib/upload';
import { exiger, exigerSession } from './middleware/auth';
import { authRoutes } from './modules/auth/routes';
import { adminRoutes } from './modules/admin/routes';
import { stockRoutes } from './modules/stock/routes';
import { caisseRoutes } from './modules/caisse/routes';
import { clotureRoutes } from './modules/cloture/routes';
import { conformiteRoutes } from './modules/conformite/routes';
import { chargesRoutes } from './modules/charges/routes';
import { preparationRoutes } from './modules/preparation/routes';
import { margesRoutes } from './modules/marges/routes';
import { dashboardRoutes } from './modules/dashboard/routes';
import { exportsRoutes } from './modules/exports/routes';
import { interneRoutes } from './modules/interne/routes';

export function creerApp() {
  const app = express();
  // Sur Vercel, l'IP cliente réelle est dans X-Forwarded-For (réécrit par la plateforme).
  app.set('trust proxy', process.env.VERCEL ? true : 'loopback');
  app.use(cors());
  // Compression gzip : indispensable pour les exports volumineux (réponses limitées à 4,5 Mo sur Vercel).
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/sante', (_req, res) => res.json({ ok: true, heure: new Date().toISOString() }));
  app.use('/api/auth', authRoutes);
  app.use('/api/interne', interneRoutes);
  // Photos produits : publiques. Justificatifs : protégés (?jeton= accepté pour les liens).
  app.get('/api/fichiers/produits/:nom', h(servirFichier('PRODUIT')));
  app.get('/api/fichiers/justificatifs/:nom', exigerSession, exiger('charges'), h(servirFichier('JUSTIFICATIF')));
  app.use('/api/admin', exigerSession, adminRoutes);
  app.use('/api/stock', exigerSession, stockRoutes);
  app.use('/api/caisse', exigerSession, caisseRoutes);
  app.use('/api/cloture', exigerSession, clotureRoutes);
  app.use('/api/conformite', exigerSession, conformiteRoutes);
  app.use('/api/charges', exigerSession, chargesRoutes);
  app.use('/api/preparation', exigerSession, exiger('preparation'), preparationRoutes);
  app.use('/api/marges', exigerSession, margesRoutes);
  app.use('/api/dashboard', exigerSession, dashboardRoutes);
  app.use('/api/exports', exigerSession, exportsRoutes);

  app.use('/api', (_req, res) => res.status(404).json({ erreur: 'Route inconnue' }));

  // En production, l'API sert aussi l'application web compilée.
  if (!process.env.VERCEL && fs.existsSync(config.dossierWeb)) {
    app.use(express.static(config.dossierWeb));
    app.get('*', (_req, res) => res.sendFile(path.join(config.dossierWeb, 'index.html')));
  }

  app.use(gestionErreurs);
  return app;
}

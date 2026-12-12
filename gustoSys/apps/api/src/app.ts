import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config';
import { gestionErreurs } from './lib/erreurs';
import { exiger, exigerSession } from './middleware/auth';
import { authRoutes } from './modules/auth/routes';
import { adminRoutes } from './modules/admin/routes';
import { stockRoutes } from './modules/stock/routes';
import { caisseRoutes } from './modules/caisse/routes';
import { clotureRoutes } from './modules/cloture/routes';
import { conformiteRoutes } from './modules/conformite/routes';
import { chargesRoutes } from './modules/charges/routes';
import { margesRoutes } from './modules/marges/routes';
import { dashboardRoutes } from './modules/dashboard/routes';
import { exportsRoutes } from './modules/exports/routes';

export function creerApp() {
  const app = express();
  app.set('trust proxy', 'loopback');
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/sante', (_req, res) => res.json({ ok: true, heure: new Date().toISOString() }));
  app.use('/api/auth', authRoutes);
  // Photos produits : publiques. Justificatifs : protégés (?jeton= accepté pour les liens).
  app.use('/api/fichiers/produits', express.static(path.join(config.dossierUploads, 'produits')));
  app.use('/api/fichiers/justificatifs', exigerSession, exiger('charges'), express.static(path.join(config.dossierUploads, 'justificatifs')));
  app.use('/api/admin', exigerSession, adminRoutes);
  app.use('/api/stock', exigerSession, stockRoutes);
  app.use('/api/caisse', exigerSession, caisseRoutes);
  app.use('/api/cloture', exigerSession, clotureRoutes);
  app.use('/api/conformite', exigerSession, conformiteRoutes);
  app.use('/api/charges', exigerSession, chargesRoutes);
  app.use('/api/marges', exigerSession, margesRoutes);
  app.use('/api/dashboard', exigerSession, dashboardRoutes);
  app.use('/api/exports', exigerSession, exportsRoutes);

  app.use('/api', (_req, res) => res.status(404).json({ erreur: 'Route inconnue' }));

  // En production, l'API sert aussi l'application web compilée.
  if (fs.existsSync(config.dossierWeb)) {
    app.use(express.static(config.dossierWeb));
    app.get('*', (_req, res) => res.sendFile(path.join(config.dossierWeb, 'index.html')));
  }

  app.use(gestionErreurs);
  return app;
}

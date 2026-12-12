import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));

function lire(nom: string, defaut?: string): string {
  const v = process.env[nom] ?? defaut;
  if (v === undefined) throw new Error(`Variable d'environnement manquante : ${nom}`);
  return v;
}

if (!process.env.DATABASE_URL) process.env.DATABASE_URL = 'file:./gustosys.db';

export const config = {
  port: parseInt(lire('API_PORT', '3001'), 10),
  jwtSecret: lire('JWT_SECRET', 'dev-jwt-secret-a-changer'),
  pinPepper: lire('PIN_PEPPER', 'dev-pin-pepper-a-changer'),
  archiveSecret: lire('ARCHIVE_SECRET', 'dev-archive-secret-a-changer'),
  dureeSession: '12h',
  dossierUploads: path.resolve(ici, '../uploads'),
  dossierArchives: path.resolve(ici, '../archives'),
  dossierWeb: path.resolve(ici, '../../web/dist'),
};

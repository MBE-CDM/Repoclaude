import path from 'node:path';

function lire(nom: string, defaut?: string): string {
  const v = process.env[nom] ?? defaut;
  if (v === undefined) throw new Error(`Variable d'environnement manquante : ${nom}`);
  return v;
}

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquante : renseignez l’URL PostgreSQL dans .env');
// Prisma exige l'URL directe (migrations) ; en local, elle est identique à l'URL principale.
if (!process.env.DATABASE_URL_UNPOOLED) process.env.DATABASE_URL_UNPOOLED = process.env.DATABASE_URL;
const enProduction = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

export const config = {
  port: parseInt(lire('API_PORT', '3001'), 10),
  // En production, aucun secret par défaut : l'application refuse de démarrer sans eux.
  jwtSecret: lire('JWT_SECRET', enProduction ? undefined : 'dev-jwt-secret-a-changer'),
  pinPepper: lire('PIN_PEPPER', enProduction ? undefined : 'dev-pin-pepper-a-changer'),
  archiveSecret: lire('ARCHIVE_SECRET', enProduction ? undefined : 'dev-archive-secret-a-changer'),
  /** Secret du déclenchement unique du jeu de démonstration en production (vide = désactivé). */
  seedSecret: process.env.SEED_SECRET ?? '',
  enProduction,
  dureeSession: '12h',
  /** Build de l'interface servi par `npm start` (hors Vercel, qui sert les fichiers statiques lui-même). */
  dossierWeb: path.resolve(process.cwd(), '../web/dist'),
};

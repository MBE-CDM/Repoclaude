// Préparation automatique de la base au lancement de `npm run dev` :
// crée le fichier .env s'il manque, applique les migrations, et lance le seed si la base est vide.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const api = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const racine = path.resolve(api, '../..');
const fichierEnv = path.join(racine, '.env');

if (!fs.existsSync(fichierEnv)) {
  const secret = () => crypto.randomBytes(32).toString('base64');
  const modele = fs.readFileSync(path.join(racine, '.env.example'), 'utf8')
    .replace('changez-moi-jwt', secret())
    .replace('changez-moi-pin', secret())
    .replace('changez-moi-archive', secret());
  fs.writeFileSync(fichierEnv, modele);
  console.log('✓ Fichier .env créé avec des secrets aléatoires');
}

for (const ligne of fs.readFileSync(fichierEnv, 'utf8').split('\n')) {
  const m = ligne.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:')) {
  console.error('✗ DATABASE_URL doit pointer vers une base PostgreSQL (voir .env.example).');
  process.exit(1);
}
process.env.DATABASE_URL_UNPOOLED ??= process.env.DATABASE_URL;
const opts = { cwd: api, stdio: 'inherit', env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1' } };

execSync('npx prisma migrate deploy', opts);
execSync('npx prisma generate', { ...opts, stdio: 'ignore' });

// Première installation : la base ne contient pas encore d'établissement.
const { PrismaClient } = await import('@prisma/client');
const client = new PrismaClient();
const premiere = (await client.etablissement.count()) === 0;
await client.$disconnect();
if (premiere) {
  console.log('→ Première installation : génération des données de démonstration…');
  execSync('npx tsx prisma/seed.ts', opts);
}

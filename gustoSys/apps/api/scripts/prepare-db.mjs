// Préparation automatique de la base au lancement de `npm run dev` :
// crée le fichier .env s'il manque, applique les migrations, et lance le seed au premier démarrage.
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

const url = process.env.DATABASE_URL ?? 'file:./gustosys.db';
const fichierDb = path.resolve(api, 'prisma', url.replace(/^file:/, ''));
const premiere = !fs.existsSync(fichierDb);
const opts = { cwd: api, stdio: 'inherit', env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1' } };

execSync('npx prisma migrate deploy', opts);
execSync('npx prisma generate', { ...opts, stdio: 'ignore' });
if (premiere) {
  console.log('→ Première installation : génération des données de démonstration…');
  execSync('npx tsx prisma/seed.ts', opts);
}

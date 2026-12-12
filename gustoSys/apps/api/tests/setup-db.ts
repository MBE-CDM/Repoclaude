import { execSync } from 'node:child_process';
import path from 'node:path';

/**
 * Prépare la base PostgreSQL dédiée aux tests (TEST_DATABASE_URL, par défaut
 * postgresql://postgres@localhost:5432/gustosys_test) : migrations puis seed complet,
 * qui commence par vider toutes les tables. Ne jamais pointer vers une base réelle.
 */
export default function setup() {
  const api = path.resolve(__dirname, '..');
  const url = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5432/gustosys_test';
  if (!/_test\b|test/.test(url)) throw new Error(`Refus : la base de test doit contenir « test » dans son nom (${url})`);
  const env = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url, JWT_SECRET: 'test', PIN_PEPPER: 'dev-pin-pepper-a-changer', PRISMA_HIDE_UPDATE_MESSAGE: '1' };
  execSync('npx prisma migrate deploy', { cwd: api, env, stdio: 'ignore' });
  execSync('npx tsx prisma/seed.ts', { cwd: api, env, stdio: 'ignore' });
}

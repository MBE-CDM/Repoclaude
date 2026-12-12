import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Prépare une base SQLite jetable dédiée aux tests (apps/api/prisma/test.db), avec le seed complet. */
export default function setup() {
  const api = path.resolve(__dirname, '..');
  for (const f of ['test.db', 'test.db-journal']) fs.rmSync(path.join(api, 'prisma', f), { force: true });
  const env = { ...process.env, DATABASE_URL: 'file:./test.db', PIN_PEPPER: 'dev-pin-pepper-a-changer', PRISMA_HIDE_UPDATE_MESSAGE: '1' };
  execSync('npx prisma migrate deploy', { cwd: api, env, stdio: 'ignore' });
  execSync('npx tsx prisma/seed.ts', { cwd: api, env, stdio: 'ignore' });
}

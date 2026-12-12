// Build de déploiement Vercel (Build Output API v3) : https://vercel.com/docs/build-output-api
//
//   .vercel/output/
//   ├── config.json                 routage : /api/* → fonction, reste → fichiers statiques / SPA
//   ├── static/                     interface PWA (apps/web/dist)
//   └── functions/api.func/         API Express empaquetée (esbuild) + fichiers tracés (Prisma, pdfkit)
//
// Étapes : prisma generate → prisma migrate deploy → vite build → esbuild → @vercel/nft.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { nodeFileTrace } from '@vercel/nft';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = path.join(racine, 'apps/api');
const sortie = path.join(racine, '.vercel/output');
const fonction = path.join(sortie, 'functions/api.func');
const env = { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1' };
const run = (cmd, cwd = racine) => execSync(cmd, { cwd, stdio: 'inherit', env });

if (!process.env.DATABASE_URL) {
  console.error('✗ DATABASE_URL absente : connectez une base Neon au projet Vercel (onglet Storage).');
  process.exit(1);
}
env.DATABASE_URL_UNPOOLED ??= env.DATABASE_URL;

console.log('→ Prisma : génération du client et migrations');
run('npx prisma generate', api);
run('npx prisma migrate deploy', api);

console.log('→ Interface web (Vite + PWA)');
run('npm run build -w @gustosys/web');

console.log('→ API : empaquetage esbuild');
fs.rmSync(sortie, { recursive: true, force: true });
const bundle = path.join(api, 'dist/vercel.cjs');
await build({
  entryPoints: [path.join(api, 'src/vercel.ts')],
  outfile: bundle,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  // Prisma (moteur natif) et pdfkit (polices AFM lues sur disque) restent des modules externes tracés par nft.
  external: ['@prisma/client', '.prisma/client', 'pdfkit'],
  sourcemap: 'inline',
  logLevel: 'warning',
});

console.log('→ API : traçage des fichiers nécessaires (nft)');
const { fileList } = await nodeFileTrace([bundle], { base: racine });
// Le moteur de requêtes Prisma est chargé dynamiquement : on l'ajoute explicitement.
const dossierPrisma = path.join(racine, 'node_modules/.prisma/client');
const fichiers = new Set(fileList);
for (const f of fs.readdirSync(dossierPrisma)) fichiers.add(path.relative(racine, path.join(dossierPrisma, f)));
for (const rel of fichiers) {
  const src = path.join(racine, rel);
  if (!fs.statSync(src).isFile()) continue;
  const dst = path.join(fonction, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}
fs.writeFileSync(path.join(fonction, '.vc-config.json'), JSON.stringify({
  runtime: 'nodejs22.x',
  handler: path.relative(racine, bundle),
  launcherType: 'Nodejs',
  shouldAddHelpers: false,
  maxDuration: 300,
}, null, 2));

console.log('→ Fichiers statiques et routage');
fs.cpSync(path.join(racine, 'apps/web/dist'), path.join(sortie, 'static'), { recursive: true });
fs.writeFileSync(path.join(sortie, 'config.json'), JSON.stringify({
  version: 3,
  routes: [
    { src: '^/api/(.*)$', dest: '/api' },
    { src: '^/(sw\\.js|workbox-.*\\.js|manifest\\.webmanifest)$', headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' }, continue: true },
    { src: '^/assets/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { handle: 'filesystem' },
    { src: '^/(.*)$', dest: '/index.html' },
  ],
}, null, 2));

const taille = [...fichiers].reduce((s, f) => s + (fs.existsSync(path.join(racine, f)) ? fs.statSync(path.join(racine, f)).size : 0), 0);
console.log(`✓ Build Vercel prêt : ${fichiers.size} fichiers pour la fonction (${(taille / 1e6).toFixed(1)} Mo)`);

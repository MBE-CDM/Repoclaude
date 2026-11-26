#!/usr/bin/env -S npx tsx
import path from 'node:path';
import { loadConfig } from './config.js';
import { FimpError, ConfigError } from './errors.js';
import { Logger } from './log.js';
import { collectReturns, defaultDateArrete, dirs, purgeArchives, redeposit, runJob } from './job.js';

const USAGE = `Middleware FIMP-01 – Intégration des impayés (Infocentre → Hub de paiement)

Usage : fimp01 <commande> --config <fichier.json> [options]

Commandes
  run        Extraction J-1, génération et dépôt de impayes_YYYYMMDD.csv
  redeposit  Redépose à l'identique le fichier d'une date (après E006)
  returns    Récupère les fichiers retour du Hub et réconcilie (E007)
  purge      Supprime les archives au-delà de la rétention

Options
  --config <f>   Configuration (défaut : $FIMP01_CONFIG ou ./config/fimp01.json)
  --date <d>     Date d'arrêté YYYY-MM-DD ou YYYYMMDD (défaut : J-1) – reprise / rejeu (RT08)
  --dry-run      Génère le fichier sans le déposer

Codes retour : 0 OK · 2 configuration · 10 E001 · 11 E002 · 12 E005 · 13 E006 · 14 E007`;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const cmd = process.argv[2];
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(USAGE); return 0; }
  const cfg = loadConfig(path.resolve(arg('config') ?? process.env.FIMP01_CONFIG ?? 'config/fimp01.json'));
  const log = new Logger(path.join(dirs(cfg).logs, `fimp01_${new Date().toISOString().slice(0, 10)}.log`));
  try {
    switch (cmd) {
      case 'run': await runJob(cfg, log, { dateArrete: arg('date'), dryRun: process.argv.includes('--dry-run') }); return 0;
      case 'redeposit': await redeposit(cfg, log, arg('date') ?? defaultDateArrete(cfg)); return 0;
      case 'returns': { const r = await collectReturns(cfg, log, arg('date') ?? defaultDateArrete(cfg)); return 'code' in r && r.code ? 14 : 0; }
      case 'purge': purgeArchives(cfg, log); return 0;
      default: console.error(`Commande inconnue : ${cmd}\n\n${USAGE}`); return 2;
    }
  } catch (e: any) {
    if (!(e instanceof FimpError)) log.error('job.exception', { message: e?.message ?? String(e) });
    return e instanceof FimpError ? e.exitCode : 1;
  } finally { await log.close(); }
}

main().then(code => process.exit(code), e => { console.error(e instanceof ConfigError ? e.message : e); process.exit(e instanceof ConfigError ? 2 : 1); });

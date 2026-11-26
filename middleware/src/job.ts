import fs from 'node:fs';
import path from 'node:path';
import type { Fimp01Config } from './config.js';
import { FimpError, fullCode, type ErrorCode } from './errors.js';
import type { Logger } from './log.js';
import { checkSourceStructure, mapLine, sortRecords, toCentimes, formatCentimes, upperKeys, type Anomaly } from './mapping.js';
import { buildCsv, fileNameFor, parseCsv, validateFile } from './csv.js';
import { openSource, readSql, type SourceSession } from './source.js';
import { openTarget, type HubTarget } from './target.js';
import { sendAlert } from './alert.js';

export interface Deps {
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  openSource?: typeof openSource;
  openTarget?: (cfg: Fimp01Config) => HubTarget;
}
const realSleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/* ---------------- Dates ---------------- */
function partsIn(tz: string | undefined, d: Date) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
/** Date d'arrêté par défaut : J-1 dans le fuseau configuré. */
export function defaultDateArrete(cfg: Fimp01Config, now = new Date()): string {
  const today = partsIn(cfg.timezone, now).date;
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
export function normalizeDate(s: string): string {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(s.trim());
  if (!m) throw new Error(`Date d'arrêté invalide : ${s} (attendu YYYY-MM-DD ou YYYYMMDD)`);
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/* ---------------- Répertoires de travail ---------------- */
export const dirs = (cfg: Fimp01Config) => ({
  out: path.join(cfg.workDir, 'out'),
  archive: path.join(cfg.workDir, 'archive'),
  anomalies: path.join(cfg.workDir, 'anomalies'),
  state: path.join(cfg.workDir, 'state'),
  retours: path.join(cfg.workDir, 'retours'),
  logs: path.join(cfg.workDir, 'logs'),
});

export interface RunState {
  dateArrete: string; fichier: string; traceId: string;
  lignesExtraites: number; lignesDeposees?: number; sommeRestantDu: string;
  anomaliesParCode: Record<string, number>;
  genereLe: string; deposeLe?: string; cible?: string; taille?: number;
  retours?: { fichiers: string[]; lignesArchivees: number; lignesEnErreur: number; reconciliation: boolean; collecteLe: string };
}

const statePath = (cfg: Fimp01Config, date: string) => path.join(dirs(cfg).state, `${date.replace(/-/g, '')}.json`);
export const readState = (cfg: Fimp01Config, date: string): RunState | undefined => {
  const p = statePath(cfg, date); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : undefined;
};
const writeState = (cfg: Fimp01Config, s: RunState) => { fs.mkdirSync(dirs(cfg).state, { recursive: true }); fs.writeFileSync(statePath(cfg, s.dateArrete), JSON.stringify(s, null, 2)); };

async function withRetry<T>(label: string, delaysSec: number[], log: Logger, sleep: (ms: number) => Promise<void>, fn: (attempt: number) => Promise<T>): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= delaysSec.length + 1; attempt++) {
    try { return await fn(attempt); } catch (e: any) {
      last = e;
      if (attempt > delaysSec.length) break;
      log.warn(`${label}.retry`, { tentative: attempt, prochaineDansSec: delaysSec[attempt - 1], erreur: String(e?.message ?? e) });
      await sleep(delaysSec[attempt - 1] * 1000);
    }
  }
  throw last;
}

async function fail(cfg: Fimp01Config, log: Logger, code: ErrorCode, message: string, cause?: unknown, extra: Record<string, unknown> = {}): Promise<never> {
  log.error('job.erreur', { code: fullCode(code), message, cause: cause ? String((cause as any)?.message ?? cause) : undefined, ...extra });
  await sendAlert(cfg, log, code, message, extra);
  throw new FimpError(code, message, cause);
}

/* ---------------- Job principal (RT01 → RT08) ---------------- */
export interface RunOptions { dateArrete?: string; dryRun?: boolean }

export async function runJob(cfg: Fimp01Config, log: Logger, opts: RunOptions = {}, deps: Deps = {}): Promise<RunState> {
  const sleep = deps.sleep ?? realSleep, now = deps.now ?? (() => new Date());
  const dateArrete = opts.dateArrete ? normalizeDate(opts.dateArrete) : defaultDateArrete(cfg, now());
  const fichier = fileNameFor(dateArrete);
  const D = dirs(cfg);
  log.context = { dateArrete, fichier };
  log.info('job.debut', { codesSociete: cfg.codesSociete, dryRun: !!opts.dryRun });

  const ymd = dateArrete.replace(/-/g, '');
  const asBind = (v: string) => (cfg.source.dateBind === 'string' ? v : Number(v));
  const binds = { dateExtraction: asBind(ymd), moisHistorisation: asBind(ymd.slice(0, 6)), codesSociete: cfg.codesSociete };
  const sql = readSql(cfg.source.extractionSqlFile);
  let session: SourceSession | undefined;
  let extraction: { columns: string[]; rows: Record<string, unknown>[] };

  try {
    // 1. Attente du chargement de l'Infocentre jusqu'à l'heure limite.
    if (cfg.source.readinessSqlFile) {
      const rsql = readSql(cfg.source.readinessSqlFile);
      for (;;) {
        let loaded = false;
        try {
          session ??= await (deps.openSource ?? openSource)(cfg.source);
          const r = await session.query(rsql, binds);
          loaded = Number(Object.values(r.rows[0] ?? {})[0] ?? 0) > 0;
        } catch (e: any) { log.warn('infocentre.verification', { erreur: e.message }); await session?.close().catch(() => {}); session = undefined; }
        if (loaded) { log.info('infocentre.charge'); break; }
        const t = partsIn(cfg.timezone, now()).time;
        if (!cfg.heureLimite || t >= cfg.heureLimite) await fail(cfg, log, 'E001', `Infocentre non chargé pour le ${dateArrete}${cfg.heureLimite ? ` à l'heure limite ${cfg.heureLimite}` : ''}`);
        log.info('infocentre.attente', { prochaineVerificationSec: cfg.attenteChargementSec, heureLimite: cfg.heureLimite });
        await sleep((cfg.attenteChargementSec ?? 600) * 1000);
      }
    }

    // 2. Extraction SQL avec retry (back-off 1, 3, 9 min par défaut).
    extraction = await withRetry('extraction', cfg.retry.extractionDelaysSec, log, sleep, async () => {
      try {
        session ??= await (deps.openSource ?? openSource)(cfg.source);
        return await session.query(sql, binds);
      } catch (e) { await session?.close().catch(() => {}); session = undefined; throw e; }
    }).catch(e => fail(cfg, log, 'E001', 'Extraction Infocentre en échec', e));
  } finally {
    await session?.close().catch(() => {});
  }

  log.info('extraction.fin', { requete: sql.replace(/\s+/g, ' ').slice(0, 2000), lignesExtraites: extraction.rows.length });
  if (extraction.rows.length === 0) await fail(cfg, log, 'E002', `Extraction sans ligne pour le ${dateArrete} : aucun fichier déposé (évite un DISPARU_PHOTO massif)`);
  const missing = checkSourceStructure(extraction.columns.length ? extraction.columns : Object.keys(extraction.rows[0]));
  if (missing.length) await fail(cfg, log, 'E001', `Résultat d'extraction non conforme au CI-IMP-A : colonnes absentes ${missing.join(', ')}`);

  // 3. Mapping + transcodification + contrôle de présence (lignes non conformes transmises et journalisées).
  const mapped = sortRecords(extraction.rows.map((row, i) => mapLine(row, i + 1, cfg)));
  const anomalies: Anomaly[] = mapped.flatMap(m => m.anomalies);
  const parCode: Record<string, number> = {};
  for (const a of anomalies) parCode[fullCode(a.code)] = (parCode[fullCode(a.code)] ?? 0) + 1;
  fs.mkdirSync(D.anomalies, { recursive: true });
  const anomalyFile = path.join(D.anomalies, `anomalies_${dateArrete.replace(/-/g, '')}.jsonl`);
  fs.writeFileSync(anomalyFile, anomalies.map(a => JSON.stringify({ dateArrete, fichier, traceId: log.traceId, ...a, code: fullCode(a.code) })).join('\n') + (anomalies.length ? '\n' : ''));
  for (const a of anomalies) log.warn('ligne.anomalie', { code: fullCode(a.code), champ: a.champ, message: a.message, id_impaye: a.id_impaye, numero_echeance: a.numero_echeance, ligne: a.ligne });

  // 4. Génération du fichier (écriture .tmp puis renommage), contrôle de structure et réconciliation.
  const sourceSum = extraction.rows.reduce((s, r) => { try { return s + toCentimes(upperKeys(r).RSTRGL ?? 0, cfg.montantDiviseur); } catch { return s; } }, 0n);
  let finalPath: string;
  try {
    const content = buildCsv(mapped.map(m => m.record), cfg);
    const errors = validateFile(fichier, content, cfg);
    if (errors.length) throw new Error(errors.join(' ; '));
    const rows = parseCsv(content, cfg.csv.separator).slice(1);
    const idx = 6; // montant_restant_du
    const fileSum = rows.reduce((s, r) => s + (r[idx] ? toCentimes(r[idx], 1) : 0n), 0n);
    if (rows.length !== extraction.rows.length) throw new Error(`réconciliation : ${rows.length} lignes au lieu de ${extraction.rows.length}`);
    if (fileSum !== sourceSum) throw new Error(`réconciliation : somme des restants dus ${formatCentimes(fileSum)} ≠ extraction ${formatCentimes(sourceSum)}`);
    fs.mkdirSync(D.out, { recursive: true });
    finalPath = path.join(D.out, fichier);
    fs.writeFileSync(`${finalPath}.tmp`, content, { encoding: 'utf8' });
    fs.renameSync(`${finalPath}.tmp`, finalPath);
    fs.mkdirSync(D.archive, { recursive: true });
    fs.copyFileSync(finalPath, path.join(D.archive, fichier));
  } catch (e: any) {
    return fail(cfg, log, 'E005', `Échec de génération du fichier : ${e.message}`, e);
  }

  const state: RunState = {
    dateArrete, fichier, traceId: log.traceId, lignesExtraites: extraction.rows.length, sommeRestantDu: formatCentimes(sourceSum),
    anomaliesParCode: parCode, genereLe: now().toISOString(),
  };
  writeState(cfg, state);
  log.info('fichier.genere', { chemin: finalPath, lignes: state.lignesExtraites, sommeRestantDu: state.sommeRestantDu, anomalies: anomalies.length });
  if (opts.dryRun) { log.info('job.fin', { dryRun: true }); return state; }

  // 5. Dépôt SFTP atomique avec retry ; en échec, le fichier reste disponible pour redépôt.
  return deposit(cfg, log, state, finalPath, deps);
}

async function deposit(cfg: Fimp01Config, log: Logger, state: RunState, file: string, deps: Deps): Promise<RunState> {
  const sleep = deps.sleep ?? realSleep, now = deps.now ?? (() => new Date());
  const target = (deps.openTarget ?? openTarget)(cfg);
  try {
    const r = await withRetry('depot', cfg.retry.depotDelaysSec, log, sleep, async () => {
      try { return await target.deposit(file, state.fichier); } catch (e) { await target.close(); throw e; }
    }).catch(e => fail(cfg, log, 'E006', `Dépôt du fichier ${state.fichier} vers le Hub en échec ; fichier conservé pour redépôt (${file})`, e, { cible: target.description }));
    const expected = fs.statSync(file).size;
    if (r.size !== expected) await fail(cfg, log, 'E006', `Taille déposée ${r.size} ≠ ${expected} octets`);
    Object.assign(state, { deposeLe: now().toISOString(), cible: target.description, taille: r.size, lignesDeposees: state.lignesExtraites });
    writeState(cfg, state);
    log.info('fichier.depose', { cible: target.description, taille: r.size, lignesDeposees: state.lignesDeposees });
    log.info('job.fin', { lignesExtraites: state.lignesExtraites, lignesDeposees: state.lignesDeposees, anomaliesParCode: state.anomaliesParCode });
    return state;
  } finally { await target.close(); }
}

/** Redépôt à l'identique d'un fichier déjà généré (RT07, RES-04). */
export async function redeposit(cfg: Fimp01Config, log: Logger, dateArrete: string, deps: Deps = {}): Promise<RunState> {
  const date = normalizeDate(dateArrete);
  const fichier = fileNameFor(date);
  log.context = { dateArrete: date, fichier };
  const file = [path.join(dirs(cfg).out, fichier), path.join(dirs(cfg).archive, fichier)].find(f => fs.existsSync(f));
  if (!file) throw new FimpError('E005', `Aucun fichier ${fichier} à redéposer : relancez le job pour cette date`);
  const state = readState(cfg, date) ?? { dateArrete: date, fichier, traceId: log.traceId, lignesExtraites: parseCsv(fs.readFileSync(file, 'utf8')).length - 1, sommeRestantDu: '', anomaliesParCode: {}, genereLe: '' };
  log.info('redepot.debut', { source: file });
  return deposit(cfg, log, state, file, deps);
}

/* ---------------- Fichiers retour du Hub (E007, réconciliation après intégration) ---------------- */
export async function collectReturns(cfg: Fimp01Config, log: Logger, dateArrete: string, deps: Deps = {}) {
  const date = normalizeDate(dateArrete);
  const state = readState(cfg, date);
  if (!state?.deposeLe) throw new Error(`Aucun dépôt enregistré pour le ${date}`);
  log.context = { dateArrete: date, fichier: state.fichier };
  const target = (deps.openTarget ?? openTarget)(cfg);
  try {
    const since = Date.parse(state.deposeLe) - 60_000;
    const files = (await target.listReturns()).filter(f => f.mtime >= since).sort((a, b) => a.mtime - b.mtime);
    const errorsF = files.filter(f => /_errors_/i.test(f.name)), archiveF = files.filter(f => /_archive_/i.test(f.name));
    if (!errorsF.length && !archiveF.length) { log.info('retours.absents', { depuis: state.deposeLe }); return { trouve: false as const }; }
    fs.mkdirSync(dirs(cfg).retours, { recursive: true });
    const count = async (names: { name: string }[], kind: string) => {
      let n = 0; const lines: Record<string, string>[] = [];
      for (const f of names) {
        const buf = await target.fetchReturn(f.name);
        fs.writeFileSync(path.join(dirs(cfg).retours, f.name), buf);
        const rows = parseCsv(buf.toString('utf8'), cfg.csv.separator);
        const [h, ...data] = rows;
        n += data.length;
        for (const r of data) lines.push(Object.fromEntries((h ?? []).map((k, i) => [k, r[i] ?? ''])));
        log.info('retours.fichier', { type: kind, nom: f.name, lignes: data.length });
      }
      return { n, lines };
    };
    const err = await count(errorsF, 'errors'), arc = await count(archiveF, 'archive');
    const deposees = state.lignesDeposees ?? state.lignesExtraites;
    const reconciliation = deposees === err.n + arc.n;
    for (const l of err.lines) log.warn('hub.rejet', { code: fullCode('E007'), code_erreur: l.code_erreur, message_erreur: l.message_erreur, id_impaye: l.id_impaye_cbs, numero_echeance: l.numero_echeance, ligne: l.ligne_numero });
    state.retours = { fichiers: [...errorsF, ...archiveF].map(f => f.name), lignesArchivees: arc.n, lignesEnErreur: err.n, reconciliation, collecteLe: new Date().toISOString() };
    writeState(cfg, state);
    log.info('retours.bilan', { lignesDeposees: deposees, lignesArchivees: arc.n, lignesEnErreur: err.n, reconciliation, tauxRejet: deposees ? +(err.n / deposees).toFixed(4) : 0 });
    if (!reconciliation) await sendAlert(cfg, log, 'E007', `Réconciliation Hub en écart : déposées ${deposees} ≠ archivées ${arc.n} + en erreur ${err.n}`);
    if (err.n > 0) {
      const taux = deposees ? err.n / deposees : 1;
      if (taux > (cfg.seuilAlerteRejet ?? 0.05)) await sendAlert(cfg, log, 'E007', `Taux de rejet Hub anormal : ${(taux * 100).toFixed(2)} % (${err.n} lignes)`);
      return { trouve: true as const, ...state.retours, code: fullCode('E007') };
    }
    return { trouve: true as const, ...state.retours };
  } finally { await target.close(); }
}

/** Purge des archives au-delà de la durée de rétention (90 jours par défaut). */
export function purgeArchives(cfg: Fimp01Config, log: Logger, now = new Date()) {
  const limit = now.getTime() - cfg.archiveRetentionDays * 86400000;
  let n = 0;
  for (const d of [dirs(cfg).archive, dirs(cfg).retours, dirs(cfg).anomalies]) {
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).mtimeMs < limit) { fs.unlinkSync(p); n++; }
    }
  }
  log.info('purge', { fichiersSupprimes: n, retentionJours: cfg.archiveRetentionDays });
  return n;
}

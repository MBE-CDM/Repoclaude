import fs from 'node:fs';
import path from 'node:path';
import { ConfigError } from './errors.js';

export type Engine = 'oracle' | 'db2' | 'postgres' | 'mssql' | 'mysql' | 'mariadb' | 'sqlite';

/** CI-IMP-A : Infocentre, accès SQL en lecture seule. */
export interface SourceConfig {
  engine: Engine;
  host?: string; port?: number; database?: string; schema?: string; user?: string;
  /** Mot de passe : jamais dans le fichier ; lu depuis la variable d'environnement nommée ici. */
  passwordEnv?: string;
  connectString?: string;
  file?: string; // SQLite
  ssl?: boolean;
  /** Requête d'extraction – binds nommés :dateExtraction, :moisHistorisation, :codesSociete (liste). */
  extractionSqlFile: string;
  /** Requête de disponibilité : 1re colonne > 0 quand l'Infocentre est chargé pour la date. */
  readinessSqlFile?: string;
  dateBind?: 'number' | 'string';
}

/* ---------------- Les trois patterns d'échange vers le Hub ---------------- */
export type PatternName = 'rabbitmq-json' | 'rest-json' | 'batch-csv';

/** Pattern 1 – RabbitMQ, messages JSON (AMQP 0-9-1, confirmations éditeur). */
export interface RabbitConfig {
  /** URL AMQP sans mot de passe, ex. amqps://middleware@rabbit:5671/hub ; mot de passe via passwordEnv. */
  url: string;
  passwordEnv?: string;
  exchange: string;
  exchangeType?: 'topic' | 'direct' | 'fanout';
  routingKey: string;
  /** Lignes par message : 1 = un message par impayé ; >1 = messages « LOT ». */
  batchSize?: number;
  /** File de retours du Hub (statuts d'intégration ligne à ligne). */
  returnQueue?: string;
  /** Déclare exchange et file (désactiver si l'infrastructure est gérée par l'équipe RabbitMQ). */
  declare?: boolean;
  confirmTimeoutMs?: number;
}

/** Pattern 2 – API REST JSON du Hub. */
export interface RestConfig {
  baseUrl: string;
  /** Chemins (gabarits {dateArrete}). */
  paths?: { ouverture?: string; lignes?: string; cloture?: string };
  batchSize?: number;
  timeoutMs?: number;
  auth?:
    | { type: 'bearer'; tokenEnv: string }
    | { type: 'apiKey'; header: string; keyEnv: string }
    | { type: 'oauth2'; tokenUrl: string; clientId: string; clientSecretEnv: string; scope?: string };
  /** Certificat client (mTLS) : chemins PEM. */
  tls?: { certFile?: string; keyFile?: string; caFile?: string };
}

/** Pattern 3 – fichier CSV déposé par SFTP ou transféré par CFT. */
export interface SftpConfig {
  host: string; port?: number; user: string;
  privateKeyFile?: string; passphraseEnv?: string; passwordEnv?: string;
  /** Empreinte SHA-256 attendue de la clé hôte (base64). */
  hostKeySha256?: string;
  inDir: string; outDir: string;
}
export interface CftConfig {
  /** Binaire CFT (ex. CFTUTL) et arguments ; jetons {fichier}, {nom}, {part}, {idf}, {parm}. */
  command: string;
  args?: string[];
  part: string;
  idf: string;
  parm?: string;
  /** Répertoire de réception CFT des fichiers retour du Hub. */
  receptionDir: string;
  timeoutMs?: number;
}
export interface BatchCsvConfig {
  transport: 'sftp' | 'cft' | 'local';
  sftp?: SftpConfig;
  cft?: CftConfig;
  local?: { inDir: string; outDir: string };
}

export interface Fimp01Config {
  codesSociete: string[];
  timezone?: string;
  source: SourceConfig;
  /** Pattern utilisé (surchargeable par --pattern). */
  pattern: PatternName;
  rabbitmq?: RabbitConfig;
  rest?: RestConfig;
  batchCsv?: BatchCsvConfig;
  /** Nom de la 28e colonne (PO-01) et sa valeur constante. */
  colonne28: { nom: string; valeur: string };
  transcodification: { typeEcheance: Record<string, string>; produit: Record<string, string>; naturePersonne: Record<string, string> };
  csv: { separator: string; lineEnding: '\n' | '\r\n'; encoding: 'utf8' };
  montantDiviseur: number;
  telephoneIndicatif?: string;
  devisesAttendues?: string[];
  retry: { extractionDelaysSec: number[]; depotDelaysSec: number[] };
  heureLimite?: string;
  attenteChargementSec?: number;
  workDir: string;
  archiveRetentionDays: number;
  alertWebhookUrl?: string;
  seuilAlerteRejet?: number;
}

export const DEFAULTS: Omit<Fimp01Config, 'codesSociete' | 'source' | 'workDir' | 'pattern'> = {
  timezone: 'Africa/Casablanca',
  colonne28: { nom: 'colonne_28', valeur: '0.00' },
  transcodification: {
    typeEcheance: { ECH: 'ECHEANCE', FIR: 'INTERET', FRS: 'FRAIS', APU: 'AUTRE' },
    produit: { CA: 'AUTO' },
    naturePersonne: { PP: 'PHYSIQUE', PM: 'MORAL' },
  },
  csv: { separator: ';', lineEnding: '\n', encoding: 'utf8' },
  montantDiviseur: 1000,
  devisesAttendues: ['MAD'],
  retry: { extractionDelaysSec: [60, 180, 540], depotDelaysSec: [60, 180, 540] },
  attenteChargementSec: 600,
  archiveRetentionDays: 90,
  seuilAlerteRejet: 0.05,
};

export function loadConfig(file: string): Fimp01Config {
  if (!fs.existsSync(file)) throw new ConfigError(`Fichier de configuration introuvable : ${file}`);
  let raw: any;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e: any) { throw new ConfigError(`Configuration JSON invalide : ${e.message}`); }
  const base = path.dirname(path.resolve(file));
  const rel = (p?: string) => (p ? path.resolve(base, p) : p);
  const cfg: Fimp01Config = {
    ...DEFAULTS, ...raw,
    colonne28: { ...DEFAULTS.colonne28, ...raw.colonne28 },
    transcodification: {
      typeEcheance: { ...DEFAULTS.transcodification.typeEcheance, ...raw.transcodification?.typeEcheance },
      produit: { ...DEFAULTS.transcodification.produit, ...raw.transcodification?.produit },
      naturePersonne: { ...DEFAULTS.transcodification.naturePersonne, ...raw.transcodification?.naturePersonne },
    },
    csv: { ...DEFAULTS.csv, ...raw.csv },
    retry: { ...DEFAULTS.retry, ...raw.retry },
  };
  cfg.workDir = rel(cfg.workDir)!;
  cfg.source = { ...cfg.source, extractionSqlFile: rel(cfg.source?.extractionSqlFile)!, readinessSqlFile: rel(cfg.source?.readinessSqlFile), file: rel(cfg.source?.file) };
  const b = cfg.batchCsv;
  if (b?.sftp?.privateKeyFile) b.sftp.privateKeyFile = rel(b.sftp.privateKeyFile);
  if (b?.local) b.local = { inDir: rel(b.local.inDir)!, outDir: rel(b.local.outDir)! };
  if (b?.cft) b.cft.receptionDir = rel(b.cft.receptionDir)!;
  if (cfg.rest?.tls) for (const k of ['certFile', 'keyFile', 'caFile'] as const) if (cfg.rest.tls[k]) cfg.rest.tls[k] = rel(cfg.rest.tls[k]);
  validate(cfg);
  return cfg;
}

export function validate(cfg: Fimp01Config, pattern: PatternName = cfg.pattern) {
  const err = (m: string) => { throw new ConfigError(`Configuration : ${m}`); };
  if (!Array.isArray(cfg.codesSociete) || !cfg.codesSociete.length) err('codesSociete doit contenir au moins un code');
  if (!cfg.source?.engine) err('source.engine obligatoire');
  if (!cfg.source.extractionSqlFile || !fs.existsSync(cfg.source.extractionSqlFile)) err(`requête d'extraction introuvable : ${cfg.source.extractionSqlFile}`);
  if (!cfg.workDir) err('workDir obligatoire');
  if (!/^[A-Za-z_]\w*$/.test(cfg.colonne28.nom)) err('colonne28.nom invalide');
  if (cfg.csv.separator.length !== 1) err('csv.separator doit être un caractère');
  if (cfg.heureLimite && !/^\d{2}:\d{2}$/.test(cfg.heureLimite)) err('heureLimite au format HH:mm');
  switch (pattern) {
    case 'rabbitmq-json':
      if (!cfg.rabbitmq?.url || !cfg.rabbitmq.exchange || !cfg.rabbitmq.routingKey) err('pattern rabbitmq-json : rabbitmq.url, exchange et routingKey obligatoires');
      break;
    case 'rest-json':
      if (!cfg.rest?.baseUrl) err('pattern rest-json : rest.baseUrl obligatoire');
      break;
    case 'batch-csv': {
      const t = cfg.batchCsv?.transport;
      if (!t) err('pattern batch-csv : batchCsv.transport obligatoire (sftp, cft ou local)');
      if (t === 'sftp' && !cfg.batchCsv!.sftp) err('batchCsv.sftp obligatoire');
      if (t === 'cft' && !cfg.batchCsv!.cft) err('batchCsv.cft obligatoire');
      if (t === 'local' && !cfg.batchCsv!.local) err('batchCsv.local obligatoire');
      break;
    }
    default: err(`pattern inconnu : ${pattern} (rabbitmq-json, rest-json ou batch-csv)`);
  }
}

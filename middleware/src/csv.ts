import type { Fimp01Config } from './config.js';
import { hubHeader, type HubRecord } from './mapping.js';

/** Nom imposé par le Hub (RT07) : impayes_YYYYMMDD.csv, YYYYMMDD = date d'arrêté J-1. */
export const fileNameFor = (dateArrete: string) => `impayes_${dateArrete.replace(/-/g, '')}.csv`;
export const FILE_NAME_RE = /^impayes_(\d{8})\.csv$/;

/** Échappement compatible OpenCSV : guillemets si séparateur, guillemet ou saut de ligne. */
export function csvField(v: string, sep: string): string {
  return v.includes(sep) || v.includes('"') || /[\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function buildCsv(records: HubRecord[], cfg: Pick<Fimp01Config, 'colonne28' | 'csv'>): string {
  const header = hubHeader(cfg);
  const { separator: sep, lineEnding: nl } = cfg.csv;
  const lines = [header.join(sep), ...records.map(r => header.map(c => csvField(r[c] ?? '', sep)).join(sep))];
  return lines.join(nl) + nl; // pas de ligne trailer
}

export function parseCsv(text: string, sep = ';'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f === '') q = true;
    else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => !(r.length === 1 && r[0] === ''));
}

/** Contrôle de structure avant dépôt (fiche § 8) : nom, entête exact (28 colonnes, ordre, casse), largeur de chaque ligne. */
export function validateFile(name: string, content: string, cfg: Pick<Fimp01Config, 'colonne28' | 'csv'>): string[] {
  const errors: string[] = [];
  if (!FILE_NAME_RE.test(name)) errors.push(`nom de fichier non conforme : ${name}`);
  const rows = parseCsv(content, cfg.csv.separator);
  const expected = hubHeader(cfg);
  if (!rows.length) return [...errors, 'fichier vide'];
  if (rows[0].join('|') !== expected.join('|')) errors.push(`entête non conforme au CI Hub (attendu ${expected.length} colonnes : ${expected.join(cfg.csv.separator)})`);
  rows.slice(1).forEach((r, i) => { if (r.length !== expected.length) errors.push(`ligne ${i + 2} : ${r.length} colonnes au lieu de ${expected.length}`); });
  return errors;
}

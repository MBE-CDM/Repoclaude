import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/** Données sensibles du flux (fiche § 10) : jamais écrites en clair dans les journaux. */
export const SENSITIVE_FIELDS = ['client_nom', 'client_prenom', 'client_rs', 'client_cin', 'client_rc', 'rib_principal_client', 'rib', 'email', 'telephone'];

export function maskValue(v: unknown): string {
  const s = String(v ?? '');
  if (!s) return s;
  return s.length <= 4 ? '****' : `${'*'.repeat(Math.min(8, s.length - 2))}${s.slice(-2)}`;
}

export function maskRecord<T extends Record<string, unknown>>(r: T): T {
  const o: any = {};
  for (const [k, v] of Object.entries(r)) o[k] = SENSITIVE_FIELDS.includes(k) || /password|passphrase|secret|token/i.test(k) ? maskValue(v) : v;
  return o;
}

export type Level = 'debug' | 'info' | 'warn' | 'error';

/** Journal JSON lignes : chaque entrée porte traceId, date d'arrêté et nom de fichier (fiche § 9 et § 12). */
export class Logger {
  readonly traceId = randomUUID();
  private stream?: fs.WriteStream;
  context: Record<string, unknown> = {};

  constructor(logFile?: string, private echo = true) {
    if (logFile) {
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      this.stream = fs.createWriteStream(logFile, { flags: 'a' });
    }
  }

  log(level: Level, event: string, data: Record<string, unknown> = {}) {
    const line = JSON.stringify({ ts: new Date().toISOString(), level, flux: 'FIMP01', traceId: this.traceId, ...this.context, event, ...maskRecord(data) });
    this.stream?.write(line + '\n');
    if (this.echo) (level === 'error' || level === 'warn' ? process.stderr : process.stdout).write(line + '\n');
  }
  info(e: string, d?: Record<string, unknown>) { this.log('info', e, d); }
  warn(e: string, d?: Record<string, unknown>) { this.log('warn', e, d); }
  error(e: string, d?: Record<string, unknown>) { this.log('error', e, d); }

  close(): Promise<void> { return new Promise(r => (this.stream ? this.stream.end(r) : r())); }
}

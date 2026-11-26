import os from 'node:os';
import type { Fimp01Config } from './config.js';
import { CODES, fullCode, type ErrorCode } from './errors.js';
import type { Logger } from './log.js';

/** Alerte : toujours journalisée ; envoyée en plus au webhook de supervision s'il est configuré. */
export async function sendAlert(cfg: Fimp01Config, log: Logger, code: ErrorCode, message: string, extra: Record<string, unknown> = {}) {
  const payload = { flux: 'FIMP01', code: fullCode(code), niveau: CODES[code].niveau, message, traceId: log.traceId, hote: os.hostname(), ...log.context, ...extra, at: new Date().toISOString() };
  log.error('alerte', payload);
  if (!cfg.alertWebhookUrl) return;
  try {
    const r = await fetch(cfg.alertWebhookUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
    if (!r.ok) log.warn('alerte.webhook', { statut: r.status });
  } catch (e: any) { log.warn('alerte.webhook', { erreur: e.message }); }
}

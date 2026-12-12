import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const nonTrouve = (quoi = 'Ressource') => new HttpError(404, `${quoi} introuvable`);
export const interdit = (msg = 'Action non autorisée pour votre rôle') => new HttpError(403, msg);
export const invalide = (msg: string, details?: unknown) => new HttpError(400, msg, details);

/** Enveloppe un handler async pour transmettre les erreurs à Express. */
export function h(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

export function gestionErreurs(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ erreur: 'Données invalides', details: err.flatten() });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ erreur: err.message, details: err.details });
  }
  const e = err as { code?: string; message?: string };
  if (e?.code === 'P2002') return res.status(409).json({ erreur: 'Cette valeur existe déjà (doublon)' });
  if (e?.code === 'P2025') return res.status(404).json({ erreur: 'Enregistrement introuvable' });
  if (e?.message?.startsWith('INALTERABLE')) return res.status(403).json({ erreur: e.message });
  console.error(err);
  return res.status(500).json({ erreur: 'Erreur interne du serveur' });
}

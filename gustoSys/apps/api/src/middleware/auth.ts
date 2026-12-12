import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { aPermission, type Permission, type Role } from '@gustosys/shared';
import { config } from '../config';
import { HttpError } from '../lib/erreurs';
import { prisma } from '../db';

export interface Session {
  uid: number;
  nom: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      session?: Session;
    }
  }
}

export function signerSession(s: Session): string {
  return jwt.sign({ ...s, typ: 'session' }, config.jwtSecret, { expiresIn: config.dureeSession as jwt.SignOptions['expiresIn'] });
}

/** Jeton court (5 min) prouvant qu'un manager a validé une action par son PIN. */
export function signerValidation(s: Session, permission: Permission): string {
  return jwt.sign({ ...s, typ: 'validation', permission }, config.jwtSecret, { expiresIn: '5m' });
}

export function lireValidation(jeton: string | undefined, permission: Permission): Session | null {
  if (!jeton) return null;
  try {
    const p = jwt.verify(jeton, config.jwtSecret) as Session & { typ: string; permission: Permission };
    if (p.typ !== 'validation' || p.permission !== permission || !aPermission(p.role, permission)) return null;
    return { uid: p.uid, nom: p.nom, role: p.role };
  } catch {
    return null;
  }
}

export async function exigerSession(req: Request, _res: Response, next: NextFunction) {
  try {
    const entete = req.headers.authorization;
    const jeton = entete?.startsWith('Bearer ') ? entete.slice(7) : (req.query.jeton as string | undefined);
    if (!jeton) throw new HttpError(401, 'Connexion requise');
    let p: Session & { typ: string };
    try {
      p = jwt.verify(jeton, config.jwtSecret) as Session & { typ: string };
    } catch {
      throw new HttpError(401, 'Session expirée, reconnectez-vous');
    }
    if (p.typ !== 'session') throw new HttpError(401, 'Jeton invalide');
    // Un utilisateur désactivé perd l'accès immédiatement, et le rôle fait foi en base.
    const u = await prisma.utilisateur.findUnique({ where: { id: p.uid } });
    if (!u || !u.actif) throw new HttpError(401, 'Compte désactivé');
    req.session = { uid: u.id, nom: u.nom, role: u.role as Role };
    next();
  } catch (e) {
    next(e);
  }
}

export function exiger(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!aPermission(req.session?.role, permission)) return next(new HttpError(403, 'Action non autorisée pour votre rôle'));
    next();
  };
}

export function session(req: Request): Session {
  if (!req.session) throw new HttpError(401, 'Connexion requise');
  return req.session;
}

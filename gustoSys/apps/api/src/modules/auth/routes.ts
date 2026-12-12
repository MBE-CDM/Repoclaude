import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, aPermission, type Permission } from '@gustosys/shared';
import { h, HttpError } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { exigerSession, session, signerSession, signerValidation } from '../../middleware/auth';
import { estBloque, noterEchec, reinitialiserEchecs, trouverParPin } from './service';
import { prisma } from '../../db';

export const authRoutes = Router();

const schemaPin = z.object({ pin: z.string().regex(/^\d{4}$/, 'PIN à 4 chiffres') });

authRoutes.post(
  '/login',
  h(async (req, res) => {
    const cle = `login:${req.ip}`;
    const attente = await estBloque(cle);
    if (attente) throw new HttpError(429, `Trop d'essais. Réessayez dans ${attente} s.`);
    const { pin } = schemaPin.parse(req.body);
    const s = await trouverParPin(pin);
    if (!s) {
      await noterEchec(cle);
      await auditer('ECHEC_CONNEXION', null, null, { ip: req.ip });
      throw new HttpError(401, 'Code PIN incorrect');
    }
    await reinitialiserEchecs(cle);
    await auditer('CONNEXION', s.uid, `utilisateur:${s.uid}`, { ip: req.ip });
    res.json({ jeton: signerSession(s), utilisateur: { id: s.uid, nom: s.nom, role: s.role } });
  }),
);

/** Liste publique des comptes actifs (prénoms seulement) pour l'écran de connexion. */
authRoutes.get(
  '/comptes',
  h(async (_req, res) => {
    const u = await prisma.utilisateur.findMany({ where: { actif: true }, select: { id: true, nom: true, role: true }, orderBy: { nom: 'asc' } });
    res.json(u);
  }),
);

authRoutes.get('/moi', exigerSession, (req, res) => {
  const s = session(req);
  res.json({ id: s.uid, nom: s.nom, role: s.role });
});

/**
 * Validation d'une action par le PIN d'un responsable (remise, annulation…)
 * sans changer d'utilisateur connecté.
 */
authRoutes.post(
  '/valider',
  exigerSession,
  h(async (req, res) => {
    const { pin, permission } = schemaPin
      .extend({ permission: z.enum(Object.keys(PERMISSIONS) as [Permission, ...Permission[]]) })
      .parse(req.body);
    const cle = `valider:${req.ip}`;
    const attente = await estBloque(cle);
    if (attente) throw new HttpError(429, `Trop d'essais. Réessayez dans ${attente} s.`);
    const s = await trouverParPin(pin);
    if (!s || !aPermission(s.role, permission)) {
      await noterEchec(cle);
      throw new HttpError(403, 'PIN non autorisé pour cette action');
    }
    await reinitialiserEchecs(cle);
    res.json({ jetonValidation: signerValidation(s, permission), valideur: { id: s.uid, nom: s.nom, role: s.role } });
  }),
);

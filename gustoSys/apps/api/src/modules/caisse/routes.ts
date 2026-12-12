import { Router } from 'express';
import { z } from 'zod';
import { aPermission, MODES_CONSO, MODES_PAIEMENT } from '@gustosys/shared';
import { prisma } from '../../db';
import { h, HttpError, nonTrouve } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { exiger, lireValidation, session, type Session } from '../../middleware/auth';
import { centsPositif, id, jour, texte } from '../../lib/zod';
import { catalogueComplet } from '../admin/catalogue';
import { annulerTicket, enregistrerVente, includeTicket, jourCourant, sessionOuverte } from './service';
import { verrouiller } from '../../lib/verrou';

export const caisseRoutes = Router();
caisseRoutes.use(exiger('caisse'));

const choixOption = z.object({ groupeId: z.number().int(), choixId: z.number().int() });
const schemaTicket = z.object({
  clientUuid: z.string().min(8).max(80),
  modeConso: z.enum(MODES_CONSO),
  lignes: z.array(z.object({
    cle: z.string().max(80),
    produitId: z.number().int().positive(),
    quantite: z.number().int().min(1).max(99),
    supplementIds: z.array(z.number().int()).default([]),
    options: z.array(choixOption).default([]),
    composants: z.array(z.object({ etapeId: z.number().int(), produitId: z.number().int(), options: z.array(choixOption).default([]) })).default([]),
    commentaire: z.string().max(200).nullable().optional(),
  })).min(1, 'Le ticket est vide').max(100),
  remise: z.discriminatedUnion('type', [
    z.object({ type: z.literal('POURCENT'), valeur: z.number().int().min(1).max(10000) }),
    z.object({ type: z.literal('MONTANT'), valeur: z.number().int().min(1) }),
  ]).nullable().optional(),
  paiements: z.array(z.object({ mode: z.enum(MODES_PAIEMENT), montantCents: z.number().int().positive() })).max(10),
  jetonValidation: z.string().optional(),
  creeLocalAt: z.string().datetime().optional(),
  numeroProvisoire: z.string().max(20).nullable().optional(),
  horsLigne: z.boolean().optional(),
});

/** Une remise exige un rôle MANAGER/ADMIN, ou la validation par PIN d'un responsable. */
function valideurRemise(moi: Session, remise: unknown, jeton?: string): number | null {
  if (!remise) return null;
  if (aPermission(moi.role, 'remise')) return moi.uid;
  const v = lireValidation(jeton, 'remise');
  if (!v) throw new HttpError(403, 'Remise : validation par le PIN d’un responsable requise');
  return v.uid;
}

caisseRoutes.get('/catalogue', h(async (_req, res) => {
  const [cat, etab] = await Promise.all([catalogueComplet(), prisma.etablissement.findUnique({ where: { id: 1 } })]);
  res.json({ ...cat, etablissement: etab, genereLe: new Date().toISOString() });
}));

// ───────────── Session de caisse ─────────────

caisseRoutes.get('/session', h(async (_req, res) => {
  const s = await sessionOuverte();
  res.json({ session: s, jour: jourCourant() });
}));

caisseRoutes.post('/session/ouvrir', h(async (req, res) => {
  const { fondCaisseCents } = z.object({ fondCaisseCents: centsPositif }).parse(req.body);
  const moi = session(req);
  const s = await prisma.$transaction(async (tx) => {
    await verrouiller(tx, 'session');
    const ouverte = await sessionOuverte(tx);
    if (ouverte) throw new HttpError(409, `La caisse est déjà ouverte depuis le ${ouverte.dateJour}`);
    const jour = jourCourant();
    const dejaClos = await tx.cloture.findUnique({ where: { type_periode: { type: 'JOUR', periode: jour } } });
    if (dejaClos) throw new HttpError(409, 'La journée a déjà été clôturée (ticket Z émis)');
    return tx.sessionCaisse.create({ data: { dateJour: jour, ouvertParId: moi.uid, fondCaisseCents } });
  });
  await auditer('OUVERTURE_CAISSE', moi.uid, `session:${s.id}`, { fondCaisseCents });
  res.status(201).json(s);
}));

// ───────────── Tickets ─────────────

caisseRoutes.post('/tickets', h(async (req, res) => {
  const d = schemaTicket.parse(req.body);
  const moi = session(req);
  const valideur = valideurRemise(moi, d.remise, d.jetonValidation);
  const r = await enregistrerVente(d, moi, valideur);
  const ticket = await prisma.ticket.findUniqueOrThrow({ where: { id: r.ticket.id }, include: includeTicket });
  res.status(r.doublon ? 200 : 201).json({ ticket, doublon: r.doublon });
}));

/** Synchronisation des ventes réalisées hors ligne (idempotente). */
caisseRoutes.post('/sync', h(async (req, res) => {
  const { tickets } = z.object({ tickets: z.array(z.unknown()).max(500) }).parse(req.body);
  const moi = session(req);
  const resultats = [];
  for (const brut of tickets) {
    const p = schemaTicket.safeParse(brut);
    const uuid = (brut as { clientUuid?: string })?.clientUuid ?? null;
    if (!p.success) {
      resultats.push({ clientUuid: uuid, ok: false, erreur: 'Données invalides' });
      continue;
    }
    try {
      const valideur = valideurRemise(moi, p.data.remise, p.data.jetonValidation);
      const r = await enregistrerVente({ ...p.data, horsLigne: true }, moi, valideur);
      resultats.push({ clientUuid: p.data.clientUuid, ok: true, ticketId: r.ticket.id, numeroJour: r.ticket.numeroJour, doublon: r.doublon });
    } catch (e) {
      resultats.push({ clientUuid: p.data.clientUuid, ok: false, erreur: (e as Error).message, definitif: e instanceof HttpError && e.status < 500 && e.status !== 409 });
    }
  }
  res.json({ resultats });
}));

caisseRoutes.get('/tickets', h(async (req, res) => {
  const q = z.object({ jour: jour.optional(), limite: z.coerce.number().int().min(1).max(500).default(100) }).parse(req.query);
  const tickets = await prisma.ticket.findMany({
    where: { dateJour: q.jour ?? jourCourant() },
    include: { serveur: { select: { nom: true } }, paiements: true, annulation: { select: { id: true } } },
    orderBy: { sequence: 'desc' },
    take: q.limite,
  });
  res.json(tickets);
}));

caisseRoutes.get('/tickets/:id', h(async (req, res) => {
  const t = await prisma.ticket.findUnique({ where: { id: id.parse(req.params.id) }, include: includeTicket });
  if (!t) throw nonTrouve('Ticket');
  res.json({ ticket: t, etablissement: await prisma.etablissement.findUnique({ where: { id: 1 } }) });
}));

caisseRoutes.post('/tickets/:id/annuler', h(async (req, res) => {
  const tid = id.parse(req.params.id);
  const { motif, jetonValidation } = z.object({ motif: texte(200).min(3, 'Motif obligatoire'), jetonValidation: z.string().optional() }).parse(req.body);
  const moi = session(req);
  let auteur: { uid: number } = moi;
  if (!aPermission(moi.role, 'annulation')) {
    const v = lireValidation(jetonValidation, 'annulation');
    if (!v) throw new HttpError(403, 'Annulation réservée à un responsable (PIN requis)');
    auteur = v;
  }
  const a = await annulerTicket(tid, motif, auteur, moi);
  res.status(201).json(await prisma.ticket.findUniqueOrThrow({ where: { id: a.id }, include: includeTicket }));
}));

caisseRoutes.post('/tickets/:id/reimpression', h(async (req, res) => {
  const tid = id.parse(req.params.id);
  await auditer('REIMPRESSION', session(req).uid, `ticket:${tid}`, {});
  res.json({ ok: true });
}));

caisseRoutes.post('/tiroir', h(async (req, res) => {
  const { motif } = z.object({ motif: texte(200) }).parse(req.body);
  await auditer('OUVERTURE_TIROIR', session(req).uid, 'tiroir', { motif });
  res.json({ ok: true });
}));

// ───────────── Tickets en attente ─────────────

const schemaAttente = z.object({ clientUuid: z.string().min(8).max(80), libelle: texte(60), contenu: z.unknown() });

caisseRoutes.get('/attente', h(async (_req, res) => {
  const l = await prisma.ticketAttente.findMany({ orderBy: { createdAt: 'asc' } });
  res.json(l.map((t) => ({ ...t, contenu: JSON.parse(t.contenuJson), contenuJson: undefined })));
}));

caisseRoutes.put('/attente', h(async (req, res) => {
  const d = schemaAttente.parse(req.body);
  const moi = session(req);
  const t = await prisma.ticketAttente.upsert({
    where: { clientUuid: d.clientUuid },
    update: { libelle: d.libelle, contenuJson: JSON.stringify(d.contenu) },
    create: { clientUuid: d.clientUuid, libelle: d.libelle, contenuJson: JSON.stringify(d.contenu), serveurId: moi.uid },
  });
  res.json(t);
}));

caisseRoutes.delete('/attente/:uuid', h(async (req, res) => {
  await prisma.ticketAttente.deleteMany({ where: { clientUuid: String(req.params.uuid) } });
  res.status(204).end();
}));

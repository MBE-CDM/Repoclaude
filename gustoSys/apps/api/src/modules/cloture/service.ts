import { divArrondi, jourParis, moisParis, LIBELLES_PAIEMENT, type ModePaiement } from '@gustosys/shared';
import { hashChaine, HASH_GENESE } from '@gustosys/shared/hash';
import type { Prisma } from '@prisma/client';
import { prisma, type Tx } from '../../db';
import { HttpError } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { sequentiel, verrouiller } from '../../lib/verrou';

export interface Synthese {
  nbTickets: number;
  nbVentes: number;
  nbAnnulations: number;
  premiereSequence: number | null;
  derniereSequence: number | null;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  totalRemisesCents: number;
  montantAnnulationsCents: number;
  panierMoyenCents: number;
  coutMatiereCents: number;
  parPaiement: { mode: string; libelle: string; montantCents: number; nb: number }[];
  parTva: { tauxBp: number; baseHtCents: number; tvaCents: number; ttcCents: number }[];
  parServeur: { serveurId: number; nom: string; nbTickets: number; totalTtcCents: number }[];
  parModeConso: { mode: string; nbTickets: number; totalTtcCents: number }[];
  especesEncaisseesCents: number;
}

/** Agrégats d'un ensemble de tickets (rapport X, ticket Z, clôtures mensuelles et annuelles). */
export async function synthese(where: Prisma.TicketWhereInput, tx: Tx | typeof prisma = prisma): Promise<Synthese> {
  const tickets = await tx.ticket.findMany({
    where,
    select: {
      id: true, sequence: true, type: true, modeConso: true, serveurId: true, totalHtCents: true, totalTvaCents: true, totalTtcCents: true,
      remiseCents: true, coutMatiereCents: true, ticketAnnuleId: true,
      serveur: { select: { nom: true } }, paiements: true, ventilationTva: true,
    },
    orderBy: { sequence: 'asc' },
  });
  const ventes = tickets.filter((t) => t.type === 'VENTE');
  const annulations = tickets.filter((t) => t.type === 'ANNULATION');
  const somme = <K extends 'totalHtCents' | 'totalTvaCents' | 'totalTtcCents' | 'remiseCents' | 'coutMatiereCents'>(k: K) => tickets.reduce((s, t) => s + t[k], 0);
  const annulesIds = new Set(annulations.map((a) => a.ticketAnnuleId));
  const ventesNettes = ventes.filter((v) => !annulesIds.has(v.id)).length;

  const paiements = new Map<string, { montantCents: number; nb: number }>();
  const tva = new Map<number, { baseHtCents: number; tvaCents: number; ttcCents: number }>();
  const serveurs = new Map<number, { nom: string; nbTickets: number; totalTtcCents: number }>();
  const modes = new Map<string, { nbTickets: number; totalTtcCents: number }>();
  for (const t of tickets) {
    for (const p of t.paiements) {
      const c = paiements.get(p.mode) ?? { montantCents: 0, nb: 0 };
      c.montantCents += p.montantCents;
      c.nb += t.type === 'VENTE' ? 1 : -1;
      paiements.set(p.mode, c);
    }
    for (const v of t.ventilationTva) {
      const c = tva.get(v.tauxBp) ?? { baseHtCents: 0, tvaCents: 0, ttcCents: 0 };
      c.baseHtCents += v.baseHtCents;
      c.tvaCents += v.tvaCents;
      c.ttcCents += v.ttcCents;
      tva.set(v.tauxBp, c);
    }
    const s = serveurs.get(t.serveurId) ?? { nom: t.serveur.nom, nbTickets: 0, totalTtcCents: 0 };
    s.nbTickets += t.type === 'VENTE' ? 1 : 0;
    s.totalTtcCents += t.totalTtcCents;
    serveurs.set(t.serveurId, s);
    const m = modes.get(t.modeConso) ?? { nbTickets: 0, totalTtcCents: 0 };
    m.nbTickets += t.type === 'VENTE' ? 1 : -1;
    m.totalTtcCents += t.totalTtcCents;
    modes.set(t.modeConso, m);
  }
  const totalTtc = somme('totalTtcCents');
  return {
    nbTickets: tickets.length,
    nbVentes: ventes.length,
    nbAnnulations: annulations.length,
    premiereSequence: tickets[0]?.sequence ?? null,
    derniereSequence: tickets.at(-1)?.sequence ?? null,
    totalHtCents: somme('totalHtCents'),
    totalTvaCents: somme('totalTvaCents'),
    totalTtcCents: totalTtc,
    totalRemisesCents: somme('remiseCents'),
    montantAnnulationsCents: annulations.reduce((s, t) => s + t.totalTtcCents, 0),
    panierMoyenCents: ventesNettes ? divArrondi(totalTtc, ventesNettes) : 0,
    coutMatiereCents: somme('coutMatiereCents'),
    parPaiement: [...paiements.entries()].map(([mode, v]) => ({ mode, libelle: LIBELLES_PAIEMENT[mode as ModePaiement] ?? mode, ...v })).sort((a, b) => b.montantCents - a.montantCents),
    parTva: [...tva.entries()].map(([tauxBp, v]) => ({ tauxBp, ...v })).sort((a, b) => a.tauxBp - b.tauxBp),
    parServeur: [...serveurs.entries()].map(([serveurId, v]) => ({ serveurId, ...v })).sort((a, b) => b.totalTtcCents - a.totalTtcCents),
    parModeConso: [...modes.entries()].map(([mode, v]) => ({ mode, ...v })),
    especesEncaisseesCents: paiements.get('ESPECES')?.montantCents ?? 0,
  };
}

export function contenuCloture(c: {
  sequence: number; type: string; periode: string; sessionCaisseId: number | null; premiereSequence: number | null; derniereSequence: number | null;
  nbTickets: number; totalHtCents: number; totalTvaCents: number; totalTtcCents: number; grandTotalPerpetuelCents: number;
  especesTheoriquesCents: number | null; especesCompteesCents: number | null; ecartEspecesCents: number | null; detailsJson: string; utilisateurId: number; createdAt: Date;
}) {
  return {
    sequence: c.sequence, type: c.type, periode: c.periode, sessionCaisseId: c.sessionCaisseId,
    premiereSequence: c.premiereSequence, derniereSequence: c.derniereSequence, nbTickets: c.nbTickets,
    totalHtCents: c.totalHtCents, totalTvaCents: c.totalTvaCents, totalTtcCents: c.totalTtcCents,
    grandTotalPerpetuelCents: c.grandTotalPerpetuelCents, especesTheoriquesCents: c.especesTheoriquesCents,
    especesCompteesCents: c.especesCompteesCents, ecartEspecesCents: c.ecartEspecesCents,
    detailsJson: c.detailsJson, utilisateurId: c.utilisateurId, createdAt: c.createdAt.toISOString(),
  };
}

type DonneesCloture = Omit<Parameters<typeof contenuCloture>[0], 'sequence' | 'createdAt'>;

export async function inscrireCloture(tx: Tx, d: DonneesCloture, createdAt = new Date()) {
  await verrouiller(tx, 'chaine');
  const dernier = await tx.cloture.findFirst({ orderBy: { sequence: 'desc' } });
  const sequence = (dernier?.sequence ?? 0) + 1;
  const hashPrecedent = dernier?.hash ?? HASH_GENESE;
  const hash = hashChaine(hashPrecedent, contenuCloture({ ...d, sequence, createdAt }));
  return tx.cloture.create({ data: { ...d, sequence, hashPrecedent, hash, createdAt } });
}

/** Grand total perpétuel : cumul TTC de toutes les ventes depuis l'origine (exigence de conservation). */
async function grandTotalAvant(tx: Tx, type: 'JOUR' | 'MOIS' | 'ANNEE') {
  const dernier = await tx.cloture.findFirst({ where: { type }, orderBy: { sequence: 'desc' } });
  return dernier?.grandTotalPerpetuelCents ?? 0;
}

/** Clôture cumulative d'une période (mois « 2026-11 » ou année « 2026 ») à partir des tickets. */
export async function cloturerPeriode(tx: Tx, type: 'MOIS' | 'ANNEE', periode: string, utilisateurId: number, createdAt = new Date()) {
  const existe = await tx.cloture.findUnique({ where: { type_periode: { type, periode } } });
  if (existe) return existe;
  const s = await synthese({ dateJour: { startsWith: periode } }, tx);
  const jours = await tx.cloture.count({ where: { type: 'JOUR', periode: { startsWith: periode } } });
  const gt = (await grandTotalAvant(tx, type)) + s.totalTtcCents;
  return inscrireCloture(tx, {
    type, periode, sessionCaisseId: null, premiereSequence: s.premiereSequence, derniereSequence: s.derniereSequence,
    nbTickets: s.nbTickets, totalHtCents: s.totalHtCents, totalTvaCents: s.totalTvaCents, totalTtcCents: s.totalTtcCents,
    grandTotalPerpetuelCents: gt, especesTheoriquesCents: null, especesCompteesCents: null, ecartEspecesCents: null,
    detailsJson: JSON.stringify({ ...s, nbJoursClotures: jours }), utilisateurId,
  }, createdAt);
}

/** Clôture des mois et années révolus qui ne l'ont pas encore été. */
export async function cloturerPeriodesEchues(tx: Tx, utilisateurId: number, maintenant = new Date(), createdAt = maintenant) {
  const moisCourant = moisParis(maintenant);
  const anneeCourante = moisCourant.slice(0, 4);
  const jours = await tx.cloture.findMany({ where: { type: 'JOUR' }, select: { periode: true } });
  const mois = [...new Set(jours.map((j) => j.periode.slice(0, 7)))].filter((m) => m < moisCourant).sort();
  const res = [];
  for (const m of mois) res.push(await cloturerPeriode(tx, 'MOIS', m, utilisateurId, createdAt));
  const annees = [...new Set(mois.map((m) => m.slice(0, 4)))].filter((a) => a < anneeCourante);
  for (const a of annees) res.push(await cloturerPeriode(tx, 'ANNEE', a, utilisateurId, createdAt));
  return res;
}

/** Ticket Z : clôture la session de caisse ouverte. */
export async function clotureJournaliere(especesCompteesCents: number, utilisateurId: number, opts: { maintenant?: Date; tx?: Tx } = {}) {
  const executer = async (tx: Tx) => {
    const session = await tx.sessionCaisse.findFirst({ where: { fermeAt: null }, orderBy: { id: 'desc' } });
    if (!session) throw new HttpError(409, 'Aucune caisse ouverte à clôturer');
    const s = await synthese({ sessionCaisseId: session.id }, tx);
    const theoriques = session.fondCaisseCents + s.especesEncaisseesCents;
    const gt = (await grandTotalAvant(tx, 'JOUR')) + s.totalTtcCents;
    const maintenant = opts.maintenant ?? new Date();
    const z = await inscrireCloture(tx, {
      type: 'JOUR', periode: session.dateJour, sessionCaisseId: session.id,
      premiereSequence: s.premiereSequence, derniereSequence: s.derniereSequence, nbTickets: s.nbTickets,
      totalHtCents: s.totalHtCents, totalTvaCents: s.totalTvaCents, totalTtcCents: s.totalTtcCents, grandTotalPerpetuelCents: gt,
      especesTheoriquesCents: theoriques, especesCompteesCents, ecartEspecesCents: especesCompteesCents - theoriques,
      detailsJson: JSON.stringify({ ...s, fondCaisseCents: session.fondCaisseCents, ouvertAt: session.ouvertAt }),
      utilisateurId,
    }, maintenant);
    await tx.sessionCaisse.update({ where: { id: session.id }, data: { fermeAt: maintenant, fermeParId: utilisateurId, especesCompteesCents } });
    await tx.ticketAttente.deleteMany({});
    await auditer('CLOTURE', utilisateurId, `cloture:${z.id}`, { type: 'JOUR', periode: session.dateJour, totalTtcCents: s.totalTtcCents, ecartEspecesCents: z.ecartEspecesCents }, tx);
    const periodes = await cloturerPeriodesEchues(tx, utilisateurId, maintenant, maintenant);
    return { z, periodes };
  };
  if (opts.tx) return executer(opts.tx);
  return sequentiel('chaine', () => prisma.$transaction(executer, { timeout: 30_000 }));
}

export { jourParis };

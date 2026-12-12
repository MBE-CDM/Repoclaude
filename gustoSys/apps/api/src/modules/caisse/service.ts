import {
  besoinsIngredients, calculerTicket, coutMatiere, jourParis, tauxPourMode, validerPaiements,
  type ComposantSaisi, type LigneSaisie, type ModeConso, type PaiementSaisi, type Remise, type ConsommationRecette, type LigneVendue,
} from '@gustosys/shared';
import { hashChaine, HASH_GENESE } from '@gustosys/shared/hash';
import type { Prisma } from '@prisma/client';
import { prisma, type Tx } from '../../db';
import { HttpError } from '../../lib/erreurs';
import { auditer } from '../../lib/audit';
import { sequentiel, verrouiller } from '../../lib/verrou';
import { catalogueComplet } from '../admin/catalogue';
import { mouvementStock } from '../stock/service';
import { annulerBons, creerBons } from '../preparation/service';

export type Catalogue = Awaited<ReturnType<typeof catalogueComplet>>;
type ProduitCat = Catalogue['produits'][number];

export interface LigneEntree {
  cle: string;
  produitId: number;
  quantite: number;
  supplementIds?: number[];
  options?: { groupeId: number; choixId: number }[];
  composants?: { etapeId: number; produitId: number; options?: { groupeId: number; choixId: number }[] }[];
  commentaire?: string | null;
}

export interface TicketEntree {
  clientUuid: string;
  modeConso: ModeConso;
  lignes: LigneEntree[];
  remise?: Remise | null;
  paiements: PaiementSaisi[];
  creeLocalAt?: string;
  numeroProvisoire?: string | null;
  horsLigne?: boolean;
}

interface LignePreparee {
  saisie: LigneSaisie;
  conso: LigneVendue;
  coutUnitaireCents: number;
  details: Record<string, unknown>;
}

function consoOptions(p: ProduitCat, options: { groupeId: number; choixId: number }[] | undefined, libelle: string) {
  const choisies: { groupeId: number; choixId: number; nom: string }[] = [];
  const conso: ConsommationRecette[] = [];
  let coutMilli = 0;
  for (const g of p.groupesOptions) {
    const sel = (options ?? []).filter((o) => o.groupeId === g.groupeId);
    if (sel.length !== g.nbChoix) throw new HttpError(400, `${libelle} : choisissez ${g.nbChoix} « ${g.nom.toLowerCase()} »`);
    for (const o of sel) {
      const c = g.choix.find((x) => x.id === o.choixId);
      if (!c) throw new HttpError(400, `${libelle} : choix invalide`);
      choisies.push({ groupeId: g.groupeId, choixId: c.id, nom: c.nom });
      if (c.ingredientId) {
        conso.push({ ingredientId: c.ingredientId, quantiteMilli: c.quantiteMilli });
        coutMilli += c.quantiteMilli * c.prixUnitaireHtCents;
      }
    }
  }
  return { choisies, conso, coutMilli };
}

function recetteConso(p: ProduitCat, mode: ModeConso) {
  const conso = p.recette.map((r) => ({ ingredientId: r.ingredientId, quantiteMilli: r.quantiteMilli, emporterSeulement: r.emporterSeulement }));
  const coutMilli = p.recette
    .filter((r) => !(r.emporterSeulement && mode === 'SUR_PLACE'))
    .reduce((s, r) => s + r.quantiteMilli * r.prixUnitaireHtCents, 0);
  return { conso, coutMilli };
}

/**
 * Transforme la saisie de la caisse en lignes chiffrées. Les prix viennent TOUJOURS
 * du catalogue serveur : un client ne peut pas imposer un prix.
 */
export function preparerLignes(cat: Catalogue, mode: ModeConso, lignes: LigneEntree[]): LignePreparee[] {
  if (!lignes.length) throw new HttpError(400, 'Le ticket est vide');
  const parId = new Map(cat.produits.map((p) => [p.id, p]));
  return lignes.map((l) => {
    const p = parId.get(l.produitId);
    if (!p || !p.actif) throw new HttpError(400, `Produit indisponible (#${l.produitId})`);
    if (!Number.isInteger(l.quantite) || l.quantite < 1 || l.quantite > 99) throw new HttpError(400, `Quantité invalide pour ${p.nom}`);

    const supplements = (l.supplementIds ?? []).map((sid) => {
      const s = p.supplements.find((x) => x.id === sid);
      if (!s) throw new HttpError(400, `Supplément non autorisé sur ${p.nom}`);
      return s;
    });
    const extras: ConsommationRecette[] = supplements.filter((s) => s.ingredientId).map((s) => ({ ingredientId: s.ingredientId!, quantiteMilli: s.quantiteMilli }));
    let coutMilli = supplements.reduce((t, s) => t + s.quantiteMilli * s.prixUnitaireHtCents, 0);
    const details: Record<string, unknown> = {};
    if (supplements.length) details.supplements = supplements.map((s) => ({ id: s.id, nom: s.nom, prixTtcCents: s.prixTtcCents }));

    let composants: ComposantSaisi[] | undefined;
    const conso: LigneVendue = { quantite: l.quantite, recette: [], extras };

    if (p.estFormule) {
      composants = p.etapes.map((e) => {
        const choix = (l.composants ?? []).find((c) => c.etapeId === e.id);
        if (!choix || !e.produitIds.includes(choix.produitId)) throw new HttpError(400, `${p.nom} : choisissez « ${e.libelle} »`);
        const cp = parId.get(choix.produitId);
        if (!cp || !cp.actif) throw new HttpError(400, `${p.nom} : produit indisponible`);
        const r = recetteConso(cp, mode);
        const o = consoOptions(cp, choix.options, cp.nom);
        coutMilli += r.coutMilli + o.coutMilli;
        conso.composants = [...(conso.composants ?? []), { recette: r.conso, extras: o.conso }];
        return { etapeId: e.id, produitId: cp.id, libelle: cp.nom, prixReferenceTtcCents: cp.prixTtcCents, tauxBp: tauxPourMode(cp, mode), options: o.choisies };
      });
      details.composants = composants.map((c) => ({ etapeId: c.etapeId, produitId: c.produitId, libelle: c.libelle, tauxBp: c.tauxBp, options: c.options }));
    } else {
      const r = recetteConso(p, mode);
      const o = consoOptions(p, l.options, p.nom);
      coutMilli += r.coutMilli + o.coutMilli;
      conso.recette = r.conso;
      conso.extras = [...extras, ...o.conso];
      if (o.choisies.length) details.options = o.choisies;
    }

    return {
      saisie: {
        cle: l.cle,
        produitId: p.id,
        libelle: p.nom,
        quantite: l.quantite,
        prixBaseTtcCents: p.prixTtcCents,
        tauxBp: tauxPourMode(p, mode),
        supplements: supplements.map((s) => ({ supplementId: s.id, nom: s.nom, prixTtcCents: s.prixTtcCents })),
        composants,
        commentaire: l.commentaire?.trim() || undefined,
      },
      conso,
      coutUnitaireCents: coutMatiere([{ quantiteMilli: coutMilli, prixUnitaireHtCents: 1 }]),
      details,
    };
  });
}

/** Contenu fiscal canonique d'un ticket, servant au calcul et à la vérification du hash. */
export function contenuTicket(t: {
  sequence: number; clientUuid: string; numeroJour: number; dateJour: string; type: string; modeConso: string;
  serveurId: number; sousTotalTtcCents: number; remiseCents: number; totalHtCents: number; totalTvaCents: number; totalTtcCents: number;
  ticketAnnuleId: number | null; motifAnnulation: string | null; creeLocalAt: Date;
  lignes: { produitId: number; libelle: string; quantite: number; prixUnitaireTtcCents: number; tauxBp: number; totalTtcCents: number; totalHtCents: number; totalTvaCents: number }[];
  paiements: { mode: string; montantCents: number }[];
  ventilationTva: { tauxBp: number; baseHtCents: number; tvaCents: number; ttcCents: number }[];
}) {
  return {
    sequence: t.sequence, clientUuid: t.clientUuid, numeroJour: t.numeroJour, dateJour: t.dateJour, type: t.type, modeConso: t.modeConso,
    serveurId: t.serveurId, sousTotalTtcCents: t.sousTotalTtcCents, remiseCents: t.remiseCents,
    totalHtCents: t.totalHtCents, totalTvaCents: t.totalTvaCents, totalTtcCents: t.totalTtcCents,
    ticketAnnuleId: t.ticketAnnuleId, motifAnnulation: t.motifAnnulation, creeLocalAt: t.creeLocalAt.toISOString(),
    lignes: t.lignes.map((l) => [l.produitId, l.libelle, l.quantite, l.prixUnitaireTtcCents, l.tauxBp, l.totalTtcCents, l.totalHtCents, l.totalTvaCents]),
    paiements: t.paiements.map((p) => [p.mode, p.montantCents]),
    tva: [...t.ventilationTva].sort((a, b) => a.tauxBp - b.tauxBp).map((v) => [v.tauxBp, v.baseHtCents, v.tvaCents, v.ttcCents]),
  };
}

export interface DonneesTicket {
  clientUuid: string;
  type: 'VENTE' | 'ANNULATION';
  modeConso: ModeConso;
  sessionCaisseId: number;
  dateJour: string;
  serveurId: number;
  sousTotalTtcCents: number;
  remiseType?: string | null;
  remiseValeur?: number | null;
  remiseCents: number;
  remiseValideeParId?: number | null;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  coutMatiereCents: number;
  ticketAnnuleId?: number | null;
  motifAnnulation?: string | null;
  annuleParId?: number | null;
  creeHorsLigne?: boolean;
  numeroProvisoire?: string | null;
  creeLocalAt: Date;
  createdAt?: Date;
  lignes: { produitId: number; libelle: string; quantite: number; prixUnitaireTtcCents: number; tauxBp: number; remiseCents: number; totalTtcCents: number; totalHtCents: number; totalTvaCents: number; coutMatiereCents: number; commentaire?: string | null; detailsJson: string }[];
  paiements: { mode: string; montantCents: number; recuCents?: number | null; renduCents?: number | null }[];
  ventilationTva: { tauxBp: number; baseHtCents: number; tvaCents: number; ttcCents: number }[];
}

/** Insère un ticket chaîné. À appeler dans une transaction ouverte sous le verrou « chaine ». */
export async function inscrireTicket(tx: Tx, d: DonneesTicket, chaine?: { sequence: number; hash: string }) {
  if (!chaine) await verrouiller(tx, 'chaine');
  const dernier = chaine ?? (await tx.ticket.findFirst({ orderBy: { sequence: 'desc' }, select: { sequence: true, hash: true } }));
  const sequence = (dernier?.sequence ?? 0) + 1;
  const hashPrecedent = dernier?.hash ?? HASH_GENESE;
  const dernierJour = await tx.ticket.findFirst({ where: { dateJour: d.dateJour }, orderBy: { numeroJour: 'desc' }, select: { numeroJour: true } });
  const numeroJour = (dernierJour?.numeroJour ?? 0) + 1;
  const base = { ...d, sequence, numeroJour, ticketAnnuleId: d.ticketAnnuleId ?? null, motifAnnulation: d.motifAnnulation ?? null };
  const hash = hashChaine(hashPrecedent, contenuTicket(base));
  return tx.ticket.create({
    data: {
      sequence, numeroJour, hashPrecedent, hash,
      clientUuid: d.clientUuid, type: d.type, modeConso: d.modeConso, sessionCaisseId: d.sessionCaisseId, dateJour: d.dateJour,
      serveurId: d.serveurId, sousTotalTtcCents: d.sousTotalTtcCents, remiseType: d.remiseType ?? null, remiseValeur: d.remiseValeur ?? null,
      remiseCents: d.remiseCents, remiseValideeParId: d.remiseValideeParId ?? null, totalHtCents: d.totalHtCents, totalTvaCents: d.totalTvaCents,
      totalTtcCents: d.totalTtcCents, coutMatiereCents: d.coutMatiereCents, ticketAnnuleId: d.ticketAnnuleId ?? null,
      motifAnnulation: d.motifAnnulation ?? null, annuleParId: d.annuleParId ?? null, creeHorsLigne: d.creeHorsLigne ?? false,
      numeroProvisoire: d.numeroProvisoire ?? null, creeLocalAt: d.creeLocalAt, createdAt: d.createdAt ?? new Date(),
      lignes: { create: d.lignes },
      paiements: { create: d.paiements },
      ventilationTva: { create: d.ventilationTva },
    },
  });
}

/** Calcule toutes les données d'un ticket de vente à partir de la saisie. */
export function chiffrerVente(cat: Catalogue, e: TicketEntree, plafondTitreRestoCents: number) {
  const preparees = preparerLignes(cat, e.modeConso, e.lignes);
  const calcul = calculerTicket(preparees.map((p) => p.saisie), e.remise ?? null);
  const paiement = validerPaiements(calcul.totalTtcCents, e.paiements, { plafondTitreRestoCents });
  if (calcul.totalTtcCents === 0 && e.paiements.length === 0) {
    paiement.ok = true;
    paiement.erreurs = [];
  }
  if (!paiement.ok) throw new HttpError(400, paiement.erreurs.join(' · '), paiement);
  const lignes = preparees.map((p, i) => {
    const lc = calcul.lignes[i];
    return {
      produitId: p.saisie.produitId,
      libelle: p.saisie.libelle,
      quantite: lc.quantite,
      prixUnitaireTtcCents: lc.prixUnitaireTtcCents,
      tauxBp: lc.tauxBp,
      remiseCents: lc.remiseCents,
      totalTtcCents: lc.totalTtcCents,
      totalHtCents: lc.totalHtCents,
      totalTvaCents: lc.totalTvaCents,
      coutMatiereCents: p.coutUnitaireCents * lc.quantite,
      commentaire: p.saisie.commentaire ?? null,
      detailsJson: JSON.stringify({ ...p.details, ...(lc.fragments.length > 1 ? { fragments: lc.fragments } : {}) }),
    };
  });
  return {
    calcul,
    paiement,
    lignes,
    besoins: besoinsIngredients(preparees.map((p) => p.conso), e.modeConso),
    coutMatiereCents: lignes.reduce((s, l) => s + l.coutMatiereCents, 0),
  };
}

export async function sessionOuverte(tx: Tx | typeof prisma = prisma) {
  return tx.sessionCaisse.findFirst({ where: { fermeAt: null }, orderBy: { id: 'desc' } });
}

/** Enregistre une vente (en ligne ou synchronisée depuis le mode hors ligne). Idempotent sur clientUuid. */
export async function enregistrerVente(e: TicketEntree, vendeur: { uid: number }, remiseValideeParId: number | null) {
  const existant = await prisma.ticket.findUnique({ where: { clientUuid: e.clientUuid } });
  if (existant) return { ticket: existant, doublon: true };

  const [cat, etab] = await Promise.all([catalogueComplet(), prisma.etablissement.findUniqueOrThrow({ where: { id: 1 } })]);
  const v = chiffrerVente(cat, e, etab.plafondTitreRestoCents);

  return sequentiel('chaine', () =>
    prisma.$transaction(async (tx) => {
      const deja = await tx.ticket.findUnique({ where: { clientUuid: e.clientUuid } });
      if (deja) return { ticket: deja, doublon: true };
      const session = await sessionOuverte(tx);
      if (!session) throw new HttpError(409, 'La caisse n’est pas ouverte : faites l’ouverture avec le fond de caisse');
      const creeLocalAt = e.creeLocalAt ? new Date(e.creeLocalAt) : new Date();
      const ticket = await inscrireTicket(tx, {
        clientUuid: e.clientUuid,
        type: 'VENTE',
        modeConso: e.modeConso,
        sessionCaisseId: session.id,
        dateJour: session.dateJour,
        serveurId: vendeur.uid,
        sousTotalTtcCents: v.calcul.sousTotalTtcCents,
        remiseType: e.remise?.type ?? null,
        remiseValeur: e.remise?.valeur ?? null,
        remiseCents: v.calcul.remiseCents,
        remiseValideeParId: v.calcul.remiseCents ? remiseValideeParId : null,
        totalHtCents: v.calcul.totalHtCents,
        totalTvaCents: v.calcul.totalTvaCents,
        totalTtcCents: v.calcul.totalTtcCents,
        coutMatiereCents: v.coutMatiereCents,
        creeHorsLigne: e.horsLigne ?? false,
        numeroProvisoire: e.numeroProvisoire ?? null,
        creeLocalAt,
        lignes: v.lignes,
        paiements: v.paiement.paiements.map((p) => ({ mode: p.mode, montantCents: p.montantCents, recuCents: p.recuCents ?? null, renduCents: p.renduCents ?? null })),
        ventilationTva: v.calcul.ventilation.map((x) => ({ tauxBp: x.tauxBp, baseHtCents: x.htCents, tvaCents: x.tvaCents, ttcCents: x.ttcCents })),
      });
      for (const [ingredientId, q] of v.besoins) {
        if (q !== 0) await mouvementStock(tx, { ingredientId, deltaMilli: -q, type: 'VENTE', utilisateurId: vendeur.uid, ticketId: ticket.id });
      }
      if (v.calcul.remiseCents) {
        await auditer('REMISE', remiseValideeParId ?? vendeur.uid, `ticket:${ticket.id}`, {
          numero: ticket.numeroJour, type: e.remise?.type, valeur: e.remise?.valeur, montantCents: v.calcul.remiseCents, vendeur: vendeur.uid,
        }, tx);
      }
      // Écrans de préparation : un bon par poste concerné (pizzaiolo, sandwichs).
      const serveur = await tx.utilisateur.findUnique({ where: { id: vendeur.uid }, select: { nom: true } });
      await creerBons(tx, ticket, serveur?.nom ?? '', v.lignes, cat);
      if (e.horsLigne) await auditer('SYNCHRO_HORS_LIGNE', vendeur.uid, `ticket:${ticket.id}`, { numeroProvisoire: e.numeroProvisoire, creeLocalAt }, tx);
      return { ticket, doublon: false, renduCents: v.paiement.renduCents };
    }),
  );
}

/**
 * Annulation : le ticket d'origine n'est jamais modifié. On crée un ticket
 * d'ANNULATION aux montants opposés, chaîné comme les autres, et on réintègre le stock.
 */
export async function annulerTicket(ticketId: number, motif: string, auteur: { uid: number }, demandeur: { uid: number }) {
  return sequentiel('chaine', () =>
    prisma.$transaction(async (tx) => {
      const t = await tx.ticket.findUnique({ where: { id: ticketId }, include: { lignes: true, paiements: true, ventilationTva: true, annulation: true } });
      if (!t) throw new HttpError(404, 'Ticket introuvable');
      if (t.type !== 'VENTE') throw new HttpError(400, 'Un ticket d’annulation ne peut pas être annulé');
      if (t.annulation) throw new HttpError(409, 'Ce ticket a déjà été annulé');
      const session = await sessionOuverte(tx);
      if (!session) throw new HttpError(409, 'La caisse n’est pas ouverte');

      const annulation = await inscrireTicket(tx, donneesAnnulation(t, motif, auteur.uid, demandeur.uid, session, new Date()));
      await annulerBons(tx, t.id);

      // Réintégration du stock consommé par la vente d'origine.
      const mouvements = await tx.mouvementStock.findMany({ where: { ticketId: t.id, type: 'VENTE' } });
      for (const m of mouvements) {
        await mouvementStock(tx, { ingredientId: m.ingredientId, deltaMilli: -m.quantiteMilli, type: 'ANNULATION', utilisateurId: auteur.uid, ticketId: annulation.id, motif });
      }
      await auditer('ANNULATION', auteur.uid, `ticket:${t.id}`, {
        numero: t.numeroJour, dateJour: t.dateJour, montantCents: t.totalTtcCents, motif, ticketAnnulation: annulation.id, demandeur: demandeur.uid,
      }, tx);
      return annulation;
    }),
  );
}

type TicketComplet = Prisma.TicketGetPayload<{ include: { lignes: true; paiements: true; ventilationTva: true } }>;

/** Données d'un ticket d'annulation : miroir négatif exact du ticket d'origine. */
export function donneesAnnulation(t: TicketComplet, motif: string, auteurUid: number, demandeurUid: number, session: { id: number; dateJour: string }, date: Date): DonneesTicket {
  return {
    clientUuid: `annulation-${t.clientUuid}`,
    type: 'ANNULATION',
    modeConso: t.modeConso as ModeConso,
    sessionCaisseId: session.id,
    dateJour: session.dateJour,
    serveurId: demandeurUid,
    sousTotalTtcCents: -t.sousTotalTtcCents,
    remiseType: t.remiseType,
    remiseValeur: t.remiseValeur,
    remiseCents: -t.remiseCents,
    totalHtCents: -t.totalHtCents,
    totalTvaCents: -t.totalTvaCents,
    totalTtcCents: -t.totalTtcCents,
    coutMatiereCents: -t.coutMatiereCents,
    ticketAnnuleId: t.id,
    motifAnnulation: motif,
    annuleParId: auteurUid,
    creeLocalAt: date,
    createdAt: date,
    lignes: t.lignes.map((l) => ({
      produitId: l.produitId, libelle: l.libelle, quantite: -l.quantite, prixUnitaireTtcCents: l.prixUnitaireTtcCents, tauxBp: l.tauxBp,
      remiseCents: -l.remiseCents, totalTtcCents: -l.totalTtcCents, totalHtCents: -l.totalHtCents, totalTvaCents: -l.totalTvaCents,
      coutMatiereCents: -l.coutMatiereCents, commentaire: l.commentaire, detailsJson: l.detailsJson,
    })),
    paiements: t.paiements.map((p) => ({ mode: p.mode, montantCents: -p.montantCents })),
    ventilationTva: t.ventilationTva.map((v) => ({ tauxBp: v.tauxBp, baseHtCents: -v.baseHtCents, tvaCents: -v.tvaCents, ttcCents: -v.ttcCents })),
  };
}

export const includeTicket = {
  lignes: true,
  paiements: true,
  ventilationTva: { orderBy: { tauxBp: 'asc' as const } },
  serveur: { select: { id: true, nom: true } },
  ticketAnnule: { select: { id: true, numeroJour: true, dateJour: true } },
  annulation: { select: { id: true, numeroJour: true } },
};

export function jourCourant() {
  return jourParis(new Date());
}

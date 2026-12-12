import { ajouterJours, divArrondi, heureParis, jourParis, LIBELLES_PAIEMENT, type ModePaiement } from '@gustosys/shared';
import { prisma } from '../../db';

const CATEGORIES_PLATS = new Set(['Pizzas', 'Sandwichs', 'Tacos', 'Formules']);

async function statsJour(jour: string, jusqua?: Date) {
  const tickets = await prisma.ticket.findMany({
    where: { dateJour: jour, ...(jusqua ? { creeLocalAt: { lte: jusqua } } : {}) },
    include: { lignes: { include: { produit: { include: { categorie: true } } } }, paiements: true, serveur: { select: { nom: true } } },
  });
  const ventesNettes = tickets.filter((t) => t.type === 'VENTE').length - tickets.filter((t) => t.type === 'ANNULATION').length;
  const ca = tickets.reduce((s, t) => s + t.totalTtcCents, 0);
  const caHt = tickets.reduce((s, t) => s + t.totalHtCents, 0);
  const parHeure = Array.from({ length: 24 }, (_, h) => ({ heure: h, caTtcCents: 0, nbTickets: 0 }));
  const parCategorie = new Map<string, { caTtcCents: number; couleur: string }>();
  const parPaiement = new Map<string, number>();
  const parServeur = new Map<string, { caTtcCents: number; nbTickets: number }>();
  let couverts = 0;
  for (const t of tickets) {
    const h = heureParis(t.creeLocalAt);
    parHeure[h].caTtcCents += t.totalTtcCents;
    parHeure[h].nbTickets += t.type === 'VENTE' ? 1 : -1;
    for (const l of t.lignes) {
      const c = l.produit.categorie;
      const e = parCategorie.get(c.nom) ?? { caTtcCents: 0, couleur: c.couleur };
      e.caTtcCents += l.totalTtcCents;
      parCategorie.set(c.nom, e);
      if (CATEGORIES_PLATS.has(c.nom)) couverts += l.quantite;
    }
    for (const p of t.paiements) parPaiement.set(p.mode, (parPaiement.get(p.mode) ?? 0) + p.montantCents);
    const s = parServeur.get(t.serveur.nom) ?? { caTtcCents: 0, nbTickets: 0 };
    s.caTtcCents += t.totalTtcCents;
    s.nbTickets += t.type === 'VENTE' ? 1 : 0;
    parServeur.set(t.serveur.nom, s);
  }
  return {
    jour,
    caTtcCents: ca,
    caHtCents: caHt,
    nbTickets: ventesNettes,
    panierMoyenCents: ventesNettes > 0 ? divArrondi(ca, ventesNettes) : 0,
    couverts,
    parHeure,
    parCategorie: [...parCategorie.entries()].map(([categorie, v]) => ({ categorie, ...v })).sort((a, b) => b.caTtcCents - a.caTtcCents),
    parPaiement: [...parPaiement.entries()].map(([mode, montantCents]) => ({ mode, libelle: LIBELLES_PAIEMENT[mode as ModePaiement], montantCents })).sort((a, b) => b.montantCents - a.montantCents),
    parServeur: [...parServeur.entries()].map(([nom, v]) => ({ nom, ...v })).sort((a, b) => b.caTtcCents - a.caTtcCents),
  };
}

/**
 * Tableau de bord d'un jour comparé au même jour la semaine précédente (J-7).
 * Pour la journée en cours, J-7 est comparé jusqu'à la même heure.
 */
export async function tableauDeBord(jour: string) {
  const estAujourdhui = jour === jourParis();
  const j7 = ajouterJours(jour, -7);
  const maintenant = new Date();
  const [courant, precedent, precedentComplet] = await Promise.all([
    statsJour(jour),
    statsJour(j7, estAujourdhui ? new Date(maintenant.getTime() - 7 * 86_400_000) : undefined),
    estAujourdhui ? statsJour(j7) : Promise.resolve(null),
  ]);
  const evolution = (a: number, b: number) => (b ? divArrondi((a - b) * 10000, b) : null);

  // Tendance des 30 derniers jours.
  const tendance = await prisma.ticket.groupBy({
    by: ['dateJour'],
    where: { dateJour: { gte: ajouterJours(jour, -29), lte: jour } },
    _sum: { totalTtcCents: true, totalHtCents: true },
    orderBy: { dateJour: 'asc' },
  });

  return {
    jour,
    estAujourdhui,
    courant,
    j7: precedent,
    j7Complet: precedentComplet,
    evolutionCaBp: evolution(courant.caTtcCents, precedent.caTtcCents),
    evolutionPanierBp: evolution(courant.panierMoyenCents, precedent.panierMoyenCents),
    evolutionTicketsBp: evolution(courant.nbTickets, precedent.nbTickets),
    tendance: tendance.map((t) => ({ jour: t.dateJour, caTtcCents: t._sum.totalTtcCents ?? 0, caHtCents: t._sum.totalHtCents ?? 0 })),
  };
}

import {
  divArrondi, estimationAtteinteSeuil, jourParis, matriceMenu, moisParis, nbJoursDansMois, seuilRentabilite, LIBELLES_QUADRANT,
} from '@gustosys/shared';
import { prisma } from '../../db';
import { catalogueComplet } from '../admin/catalogue';
import { chargesPeriode } from '../charges/service';

/** Ventes par produit sur une période (quantités nettes des annulations). */
export async function ventesParProduit(du: string, au: string) {
  const g = await prisma.ligneTicket.groupBy({
    by: ['produitId'],
    where: { ticket: { dateJour: { gte: du, lte: au } } },
    _sum: { quantite: true, totalHtCents: true, totalTtcCents: true, coutMatiereCents: true },
  });
  return new Map(g.map((x) => [x.produitId, {
    quantite: x._sum.quantite ?? 0,
    caHtCents: x._sum.totalHtCents ?? 0,
    caTtcCents: x._sum.totalTtcCents ?? 0,
    coutMatiereCents: x._sum.coutMatiereCents ?? 0,
  }]));
}

export async function margesProduits(du: string, au: string) {
  const [cat, ventes] = await Promise.all([catalogueComplet(), ventesParProduit(du, au)]);
  const lignes = cat.produits
    .filter((p) => p.actif || ventes.has(p.id))
    .map((p) => {
      const v = ventes.get(p.id) ?? { quantite: 0, caHtCents: 0, caTtcCents: 0, coutMatiereCents: 0 };
      const margeRealisee = v.caHtCents - v.coutMatiereCents;
      return {
        id: p.id,
        nom: p.nom,
        categorie: p.categorie,
        estFormule: p.estFormule,
        actif: p.actif,
        tauxBp: p.tvaSurPlaceBp,
        ...p.marge,
        quantite: v.quantite,
        caHtCents: v.caHtCents,
        coutMatiereVenduCents: v.coutMatiereCents,
        margeRealiseeCents: margeRealisee,
        margeUnitaireCents: v.quantite ? divArrondi(margeRealisee, v.quantite) : p.marge.margeBruteCents,
      };
    });
  const vendus = lignes.filter((l) => l.quantite > 0);
  const matrice = matriceMenu(vendus);
  const quadrants = new Map(matrice.map((m) => [m.id, m.quadrant]));
  const avecQuadrant = lignes.map((l) => {
    const quadrant = quadrants.get(l.id) ?? 'POIDS_MORT';
    return { ...l, quadrant, libelleQuadrant: LIBELLES_QUADRANT[quadrant] };
  });
  return {
    du, au,
    produits: avecQuadrant,
    topVentes: [...avecQuadrant].sort((a, b) => b.quantite - a.quantite).slice(0, 5),
    topMarge: [...avecQuadrant].sort((a, b) => b.margeRealiseeCents - a.margeRealiseeCents).slice(0, 5),
    poidsMorts: avecQuadrant.filter((l) => l.quadrant === 'POIDS_MORT' && l.actif),
  };
}

/** Indicateurs globaux d'une période : CA, coût matière, marge, charges, résultat, seuil de rentabilité. */
export async function margeGlobale(du: string, au: string) {
  const [agg, charges] = await Promise.all([
    prisma.ticket.aggregate({ where: { dateJour: { gte: du, lte: au } }, _sum: { totalHtCents: true, totalTtcCents: true, coutMatiereCents: true }, _count: true }),
    chargesPeriode(du, au),
  ]);
  const caHt = agg._sum.totalHtCents ?? 0;
  const cout = agg._sum.coutMatiereCents ?? 0;
  const marge = caHt - cout;
  const tauxMarge = caHt > 0 ? divArrondi(marge * 10000, caHt) : 0;
  const resultat = marge - charges.totalHorsMatiereHtCents;
  const seuilPeriode = seuilRentabilite(charges.fixesHtCents, tauxMarge);

  // Seuil mensuel et date estimée d'atteinte sur le mois courant.
  const mois = moisParis();
  const auj = jourParis();
  const chargesMois = await chargesPeriode(`${mois}-01`, `${mois}-${String(nbJoursDansMois(mois)).padStart(2, '0')}`);
  const parJour = await prisma.ticket.groupBy({ by: ['dateJour'], where: { dateJour: { startsWith: mois, lte: auj } }, _sum: { totalHtCents: true, coutMatiereCents: true } });
  const jourMap = new Map(parJour.map((j) => [j.dateJour, j._sum]));
  const caMois = parJour.reduce((s, j) => s + (j._sum.totalHtCents ?? 0), 0);
  const margeMois = caMois - parJour.reduce((s, j) => s + (j._sum.coutMatiereCents ?? 0), 0);
  const tauxMois = caMois > 0 ? divArrondi(margeMois * 10000, caMois) : tauxMarge;
  const seuilMois = seuilRentabilite(chargesMois.fixesHtCents, tauxMois);
  const jourCourant = Number(auj.slice(8, 10));
  // Jours écoulés (jusqu'à hier) pour la projection, aujourd'hui inclus s'il a déjà des ventes.
  const nbJoursObserves = jourMap.has(auj) ? jourCourant : Math.max(jourCourant - 1, 0);
  const caJours = Array.from({ length: nbJoursObserves }, (_, i) => jourMap.get(`${mois}-${String(i + 1).padStart(2, '0')}`)?.totalHtCents ?? 0);
  const estimation = seuilMois ? estimationAtteinteSeuil(seuilMois, caJours, nbJoursDansMois(mois)) : null;

  return {
    du, au,
    nbTickets: agg._count,
    caHtCents: caHt,
    caTtcCents: agg._sum.totalTtcCents ?? 0,
    coutMatiereCents: cout,
    margeBruteCents: marge,
    tauxMargeBp: tauxMarge,
    foodCostBp: caHt > 0 ? divArrondi(cout * 10000, caHt) : 0,
    charges,
    resultatNetCents: resultat,
    seuilRentabilitePeriodeCents: seuilPeriode,
    mois: {
      mois,
      caHtCents: caMois,
      chargesFixesHtCents: chargesMois.fixesHtCents,
      tauxMargeBp: tauxMois,
      seuilRentabiliteCents: seuilMois,
      progressionBp: seuilMois ? divArrondi(caMois * 10000, seuilMois) : 0,
      jourAtteinte: estimation?.jour ?? null,
      atteint: estimation?.atteint ?? false,
      dateAtteinte: estimation?.jour ? `${mois}-${String(estimation.jour).padStart(2, '0')}` : null,
      projectionFinMoisCents: estimation?.projeteFinMoisCents ?? 0,
    },
  };
}

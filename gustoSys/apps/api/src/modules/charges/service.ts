import { ajouterJours, ecartJours, montantChargeMois, nbJoursDansMois, prorataJours, type CategorieCharge } from '@gustosys/shared';
import { prisma } from '../../db';

/** CA HT par mois (total et livraison) pour l'assiette des charges en %. */
export async function caHtParMois(moisListe: string[]) {
  const res = new Map<string, { total: number; livraison: number }>();
  for (const m of moisListe) {
    const [total, livraison] = await Promise.all([
      prisma.ticket.aggregate({ where: { dateJour: { startsWith: m } }, _sum: { totalHtCents: true } }),
      prisma.ticket.aggregate({ where: { dateJour: { startsWith: m }, modeConso: 'LIVRAISON' }, _sum: { totalHtCents: true } }),
    ]);
    res.set(m, { total: total._sum.totalHtCents ?? 0, livraison: livraison._sum.totalHtCents ?? 0 });
  }
  return res;
}

export function moisEntre(du: string, au: string): string[] {
  const res: string[] = [];
  let m = du.slice(0, 7);
  while (m <= au.slice(0, 7)) {
    res.push(m);
    const [a, mm] = m.split('-').map(Number);
    m = mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, '0')}`;
  }
  return res;
}

export interface ChargesPeriode {
  totalHtCents: number;
  fixesHtCents: number;
  variablesHtCents: number;
  /** Hors achats matière (déjà comptés dans le coût matière consommé). */
  totalHorsMatiereHtCents: number;
  parCategorie: { categorie: CategorieCharge; montantHtCents: number }[];
  parMois: { mois: string; montantHtCents: number; fixesHtCents: number; parCategorie: Record<string, number> }[];
}

/** Charges imputées à une période (au prorata des jours pour les mois partiels). */
export async function chargesPeriode(du: string, au: string): Promise<ChargesPeriode> {
  const charges = await prisma.charge.findMany();
  const mois = moisEntre(du, au);
  const ca = await caHtParMois(mois);
  const parCat = new Map<string, number>();
  let fixes = 0;
  let variables = 0;
  const parMois: ChargesPeriode['parMois'] = [];
  for (const m of mois) {
    const debut = du > `${m}-01` ? du : `${m}-01`;
    const finMois = `${m}-${String(nbJoursDansMois(m)).padStart(2, '0')}`;
    const fin = au < finMois ? au : finMois;
    const nbJours = ecartJours(debut, fin) + 1;
    const complet = nbJours === nbJoursDansMois(m);
    const entree = { mois: m, montantHtCents: 0, fixesHtCents: 0, parCategorie: {} as Record<string, number> };
    for (const c of charges) {
      const base = c.baseCa === 'LIVRAISON' ? ca.get(m)!.livraison : ca.get(m)!.total;
      // Les charges en % du CA s'appliquent au CA réel de la période : pas de prorata.
      const fixePart = montantChargeMois({ ...c, pourcentCaBp: null }, m);
      const pctPart = c.pourcentCaBp ? montantChargeMois({ ...c, montantHtCents: 0 }, m, base) : 0;
      const montant = (complet || c.periodicite === 'PONCTUELLE' ? fixePart : prorataJours(fixePart, nbJours, m)) + pctPart;
      if (c.periodicite === 'PONCTUELLE' && !complet && !(c.date >= debut && c.date <= fin)) continue;
      if (!montant) continue;
      parCat.set(c.categorie, (parCat.get(c.categorie) ?? 0) + montant);
      entree.parCategorie[c.categorie] = (entree.parCategorie[c.categorie] ?? 0) + montant;
      entree.montantHtCents += montant;
      if (c.nature === 'FIXE') {
        fixes += montant;
        entree.fixesHtCents += montant;
      } else variables += montant;
    }
    parMois.push(entree);
  }
  const total = fixes + variables;
  return {
    totalHtCents: total,
    fixesHtCents: fixes,
    variablesHtCents: variables,
    totalHorsMatiereHtCents: total - (parCat.get('MATIERE') ?? 0),
    parCategorie: [...parCat.entries()].map(([categorie, montantHtCents]) => ({ categorie: categorie as CategorieCharge, montantHtCents })).sort((a, b) => b.montantHtCents - a.montantHtCents),
    parMois,
  };
}

export { ajouterJours };

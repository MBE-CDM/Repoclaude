import { divArrondi } from './money';
import { nbJoursDansMois } from './dates';

export interface ChargeCalcul {
  montantHtCents: number;
  periodicite: 'PONCTUELLE' | 'MENSUELLE' | 'ANNUELLE' | string;
  date: string; // AAAA-MM-JJ
  dateFin?: string | null;
  pourcentCaBp?: number | null;
  baseCa?: string | null;
}

/**
 * Montant HT d'une charge imputé à un mois « AAAA-MM ».
 *  - ponctuelle : dans le mois de sa date ;
 *  - mensuelle : chaque mois entre sa date de début et sa date de fin ;
 *  - annuelle : lissée sur 12 mois (montant / 12) pendant sa période de validité ;
 *  - en % du CA : pourcentage du CA HT de la base (livraison ou total) du mois.
 */
export function montantChargeMois(c: ChargeCalcul, mois: string, caBaseHtCents = 0): number {
  const debutMois = `${mois}-01`;
  const finMois = `${mois}-${String(nbJoursDansMois(mois)).padStart(2, '0')}`;
  const variable = c.pourcentCaBp ? divArrondi(caBaseHtCents * c.pourcentCaBp, 10000) : 0;
  if (c.periodicite === 'PONCTUELLE') {
    return c.date >= debutMois && c.date <= finMois ? c.montantHtCents + variable : 0;
  }
  const actif = c.date <= finMois && (!c.dateFin || c.dateFin >= debutMois);
  if (!actif) return 0;
  if (c.periodicite === 'ANNUELLE') return divArrondi(c.montantHtCents, 12) + variable;
  return c.montantHtCents + variable;
}

/** Imputation sur une période partielle d'un mois (prorata des jours). */
export function prorataJours(montantMoisCents: number, nbJours: number, mois: string): number {
  return divArrondi(montantMoisCents * nbJours, nbJoursDansMois(mois));
}

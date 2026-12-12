import { describe, expect, it } from 'vitest';
import { montantChargeMois, prorataJours } from '../src';

describe('Charges', () => {
  const loyer = { montantHtCents: 180000, periodicite: 'MENSUELLE', date: '2026-01-01' };
  it('mensuelle : chaque mois à partir de sa date', () => {
    expect(montantChargeMois(loyer, '2026-12')).toBe(180000);
    expect(montantChargeMois(loyer, '2025-12')).toBe(0);
    expect(montantChargeMois({ ...loyer, dateFin: '2026-06-30' }, '2026-07')).toBe(0);
  });
  it('ponctuelle : uniquement dans son mois', () => {
    const c = { montantHtCents: 50000, periodicite: 'PONCTUELLE', date: '2026-12-05' };
    expect(montantChargeMois(c, '2026-12')).toBe(50000);
    expect(montantChargeMois(c, '2026-11')).toBe(0);
  });
  it('annuelle : lissée sur 12 mois', () => {
    expect(montantChargeMois({ montantHtCents: 120000, periodicite: 'ANNUELLE', date: '2026-03-01' }, '2026-12')).toBe(10000);
  });
  it('commission en % du CA livraison', () => {
    const c = { montantHtCents: 0, periodicite: 'MENSUELLE', date: '2026-01-01', pourcentCaBp: 3000, baseCa: 'LIVRAISON' };
    expect(montantChargeMois(c, '2026-12', 500000)).toBe(150000);
  });
  it('prorata de jours', () => {
    expect(prorataJours(310000, 10, '2026-12')).toBe(100000);
  });
});

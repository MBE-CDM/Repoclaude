import { describe, expect, it } from 'vitest';
import { decomposerRendu, renduMonnaie, validerPaiements } from '../src';

const opts = { plafondTitreRestoCents: 2500 };

describe('Rendu de monnaie', () => {
  it('calcule le rendu', () => {
    expect(renduMonnaie(1350, 2000)).toBe(650);
    expect(renduMonnaie(1350, 1350)).toBe(0);
    expect(() => renduMonnaie(1350, 1000)).toThrow();
  });
  it('décompose en billets et pièces', () => {
    expect(decomposerRendu(650)).toEqual([
      { coupureCents: 500, nombre: 1 },
      { coupureCents: 100, nombre: 1 },
      { coupureCents: 50, nombre: 1 },
    ]);
    expect(decomposerRendu(3880).map((c) => c.coupureCents)).toEqual([2000, 1000, 500, 200, 100, 50, 20, 10]);
  });
});

describe('Encaissement', () => {
  it('espèces avec rendu', () => {
    const r = validerPaiements(1350, [{ mode: 'ESPECES', montantCents: 2000 }], opts);
    expect(r.ok).toBe(true);
    expect(r.renduCents).toBe(650);
    expect(r.paiements[0]).toMatchObject({ montantCents: 1350, recuCents: 2000, renduCents: 650 });
  });
  it('paiement mixte titre-restaurant + CB', () => {
    const r = validerPaiements(1590, [{ mode: 'TITRE_RESTAURANT', montantCents: 1000 }, { mode: 'CB', montantCents: 590 }], opts);
    expect(r.ok).toBe(true);
    expect(r.renduCents).toBe(0);
  });
  it('mixte TR + espèces : rendu uniquement sur les espèces', () => {
    const r = validerPaiements(1590, [{ mode: 'TITRE_RESTAURANT', montantCents: 900 }, { mode: 'ESPECES', montantCents: 1000 }], opts);
    expect(r.ok).toBe(true);
    expect(r.renduCents).toBe(310);
  });
  it('refuse un titre-restaurant au-dessus du plafond', () => {
    const r = validerPaiements(4000, [{ mode: 'TITRE_RESTAURANT', montantCents: 3000 }, { mode: 'CB', montantCents: 1000 }], opts);
    expect(r.ok).toBe(false);
  });
  it('refuse un titre-restaurant supérieur au total (pas de rendu)', () => {
    const r = validerPaiements(800, [{ mode: 'TITRE_RESTAURANT', montantCents: 1000 }], opts);
    expect(r.ok).toBe(false);
  });
  it('refuse une CB supérieure au reste dû', () => {
    expect(validerPaiements(800, [{ mode: 'CB', montantCents: 1000 }], opts).ok).toBe(false);
  });
  it('signale un paiement incomplet', () => {
    const r = validerPaiements(1500, [{ mode: 'CB', montantCents: 1000 }], opts);
    expect(r.ok).toBe(false);
    expect(r.resteADuCents).toBe(500);
  });
});

import { describe, expect, it } from 'vitest';
import { calculerTicket, decomposerTtc, htDepuisTtc, ttcDepuisHt, ventilerFormule, tauxPourMode, formatEuro, formatTaux, parseEuro, repartir, divArrondi } from '../src';

describe('Montants en centimes', () => {
  it('formate en euros à la française', () => {
    expect(formatEuro(1250)).toBe('12,50 €');
    expect(formatEuro(5)).toBe('0,05 €');
    expect(formatEuro(123456789)).toBe('1 234 567,89 €');
    expect(formatEuro(-350)).toBe('−3,50 €');
  });
  it('parse les saisies', () => {
    expect(parseEuro('12,5')).toBe(1250);
    expect(parseEuro('12.50 €')).toBe(1250);
    expect(parseEuro('3')).toBe(300);
    expect(parseEuro('abc')).toBeNull();
    expect(parseEuro('1,234')).toBeNull();
  });
  it('formate les taux', () => {
    expect(formatTaux(550)).toBe('5,5 %');
    expect(formatTaux(1000)).toBe('10 %');
    expect(formatTaux(2000)).toBe('20 %');
  });
  it('arrondit au plus proche, demi vers l’extérieur', () => {
    expect(divArrondi(5, 2)).toBe(3);
    expect(divArrondi(-5, 2)).toBe(-3);
    expect(divArrondi(4, 3)).toBe(1);
  });
  it('répartit sans perdre de centime', () => {
    expect(repartir(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(repartir(1590, [1100, 250, 400]).reduce((a, b) => a + b)).toBe(1590);
    expect(repartir(-100, [1, 1, 1]).reduce((a, b) => a + b)).toBe(-100);
    expect(() => repartir(1.5, [1])).toThrow();
  });
});

describe('TVA', () => {
  it('HT = TTC / (1 + taux), arrondi au centime', () => {
    expect(htDepuisTtc(1100, 1000)).toBe(1000); // 11,00 € à 10 %
    expect(htDepuisTtc(950, 1000)).toBe(864); // 863,63… → 864
    expect(htDepuisTtc(350, 2000)).toBe(292); // 291,66… → 292
    expect(htDepuisTtc(250, 550)).toBe(237); // 236,96… → 237
    expect(htDepuisTtc(0, 1000)).toBe(0);
  });
  it('TVA = TTC − HT, sans perte', () => {
    const d = decomposerTtc(950, 1000);
    expect(d.htCents + d.tvaCents).toBe(950);
    expect(d.tvaCents).toBe(86);
  });
  it('gère les montants négatifs (annulation) symétriquement', () => {
    expect(htDepuisTtc(-950, 1000)).toBe(-864);
    expect(decomposerTtc(-350, 2000).tvaCents).toBe(-58);
  });
  it('TTC depuis HT', () => {
    expect(ttcDepuisHt(1000, 2000)).toBe(1200);
  });
  it('taux selon le mode : la livraison suit l’emporter', () => {
    const coca = { tvaSurPlaceBp: 1000, tvaEmporterBp: 550 };
    expect(tauxPourMode(coca, 'SUR_PLACE')).toBe(1000);
    expect(tauxPourMode(coca, 'EMPORTER')).toBe(550);
    expect(tauxPourMode(coca, 'LIVRAISON')).toBe(550);
  });

  it('arrondit par ligne puis somme (≠ arrondi global)', () => {
    // 3 lignes à 0,10 € TTC, 20 % : chaque HT = 0,0833 → 0,08 ; somme 0,24.
    // Arrondi global : 0,30 / 1,2 = 0,25. On doit obtenir 0,24.
    const t = calculerTicket(
      [1, 2, 3].map((i) => ({ cle: `l${i}`, produitId: i, libelle: 'x', quantite: 1, prixBaseTtcCents: 10, tauxBp: 2000 })),
    );
    expect(t.totalHtCents).toBe(24);
    expect(t.totalTvaCents).toBe(6);
    expect(t.totalTtcCents).toBe(30);
  });

  it('ventile un ticket multi-taux', () => {
    const t = calculerTicket([
      { cle: 'a', produitId: 1, libelle: 'Reine', quantite: 2, prixBaseTtcCents: 1100, tauxBp: 1000 },
      { cle: 'b', produitId: 2, libelle: 'Bière', quantite: 1, prixBaseTtcCents: 350, tauxBp: 2000 },
      { cle: 'c', produitId: 3, libelle: 'Eau', quantite: 1, prixBaseTtcCents: 150, tauxBp: 550 },
    ]);
    expect(t.totalTtcCents).toBe(2700);
    expect(t.ventilation.map((v) => v.tauxBp)).toEqual([550, 1000, 2000]);
    const dix = t.ventilation.find((v) => v.tauxBp === 1000)!;
    expect(dix).toMatchObject({ htCents: 2000, tvaCents: 200, ttcCents: 2200 });
    expect(t.totalHtCents + t.totalTvaCents).toBe(t.totalTtcCents);
  });

  it('ajoute les suppléments au prix unitaire', () => {
    const t = calculerTicket([
      {
        cle: 'a', produitId: 1, libelle: 'Tacos M', quantite: 2, prixBaseTtcCents: 750, tauxBp: 1000,
        supplements: [{ supplementId: 1, nom: 'Fromage', prixTtcCents: 100 }, { supplementId: 3, nom: 'Œuf', prixTtcCents: 80 }],
      },
    ]);
    expect(t.lignes[0].prixUnitaireTtcCents).toBe(930);
    expect(t.totalTtcCents).toBe(1860);
  });

  it('répartit une formule à taux multiples au prorata des prix de référence', () => {
    // Menu Pizza 15,90 € à emporter : pizza 10 %, canette 5,5 %, dessert emballé 5,5 %
    const v = ventilerFormule(1590, [
      { prixReferenceTtcCents: 1100, tauxBp: 1000 },
      { prixReferenceTtcCents: 250, tauxBp: 550 },
      { prixReferenceTtcCents: 400, tauxBp: 550 },
    ]);
    expect(v.reduce((s, x) => s + x.ttcCents, 0)).toBe(1590);
    expect(v.map((x) => x.ttcCents)).toEqual([1000, 227, 363]); // restes égaux : le premier reçoit le centime
  });

  it('applique une remise en % répartie sur les lignes', () => {
    const t = calculerTicket(
      [
        { cle: 'a', produitId: 1, libelle: 'Reine', quantite: 1, prixBaseTtcCents: 1100, tauxBp: 1000 },
        { cle: 'b', produitId: 2, libelle: 'Bière', quantite: 1, prixBaseTtcCents: 350, tauxBp: 2000 },
      ],
      { type: 'POURCENT', valeur: 1000 },
    );
    expect(t.remiseCents).toBe(145);
    expect(t.totalTtcCents).toBe(1305);
    expect(t.lignes.reduce((s, l) => s + l.remiseCents, 0)).toBe(145);
    expect(t.totalHtCents + t.totalTvaCents).toBe(1305);
  });

  it('plafonne une remise en euros au sous-total', () => {
    const t = calculerTicket([{ cle: 'a', produitId: 1, libelle: 'Cookie', quantite: 1, prixBaseTtcCents: 200, tauxBp: 550 }], {
      type: 'MONTANT', valeur: 500,
    });
    expect(t.totalTtcCents).toBe(0);
  });

  it('refuse une quantité nulle ou décimale', () => {
    expect(() => calculerTicket([{ cle: 'a', produitId: 1, libelle: 'x', quantite: 0, prixBaseTtcCents: 100, tauxBp: 1000 }])).toThrow();
    expect(() => calculerTicket([{ cle: 'a', produitId: 1, libelle: 'x', quantite: 1.5, prixBaseTtcCents: 100, tauxBp: 1000 }])).toThrow();
  });
});

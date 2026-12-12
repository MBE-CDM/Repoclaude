import { describe, expect, it } from 'vitest';
import { coutMatiere, estimationAtteinteSeuil, indicateursMarge, matriceMenu, prixConseille, seuilRentabilite } from '../src';

// Pizza Reine : 1 pâte + 0,08 kg sauce + 0,12 kg mozza + 0,06 kg jambon + 0,04 kg champignons
const reine = [
  { quantiteMilli: 1000, prixUnitaireHtCents: 45 },
  { quantiteMilli: 80, prixUnitaireHtCents: 220 },
  { quantiteMilli: 120, prixUnitaireHtCents: 750 },
  { quantiteMilli: 60, prixUnitaireHtCents: 900 },
  { quantiteMilli: 40, prixUnitaireHtCents: 400 },
];

describe('Marges', () => {
  it('coût matière de la Reine', () => {
    // 45 + 17,6 + 90 + 54 + 16 = 222,6 → 223 centimes
    expect(coutMatiere(reine)).toBe(223);
  });
  it('indicateurs complets', () => {
    const i = indicateursMarge({ prixTtcCents: 1100, tauxBp: 1000, coutMatiereCents: 223, foodCostCibleBp: 3000, foodCostAlerteBp: 3500 });
    expect(i.prixHtCents).toBe(1000);
    expect(i.margeBruteCents).toBe(777);
    expect(i.tauxMargeBp).toBe(7770);
    expect(i.foodCostBp).toBe(2230);
    expect(i.coefficientCentiemes).toBe(448);
    expect(i.niveau).toBe('BON');
  });
  it('food cost en alerte au-delà de 35 %', () => {
    const i = indicateursMarge({ prixTtcCents: 1100, tauxBp: 1000, coutMatiereCents: 400, foodCostCibleBp: 3000, foodCostAlerteBp: 3500 });
    expect(i.foodCostBp).toBe(4000);
    expect(i.niveau).toBe('ALERTE');
    const j = indicateursMarge({ prixTtcCents: 1100, tauxBp: 1000, coutMatiereCents: 320, foodCostCibleBp: 3000, foodCostAlerteBp: 3500 });
    expect(j.niveau).toBe('ATTENTION');
  });
  it('prix conseillé pour un food cost cible', () => {
    // coût 4,00 € à 30 % → HT 13,34 € → TTC 14,67 € → arrondi 14,70 €
    expect(prixConseille(400, 3000, 1000)).toBe(1470);
    expect(prixConseille(0, 3000, 1000)).toBeNull();
  });
  it('seuil de rentabilité', () => {
    expect(seuilRentabilite(900000, 7000)).toBe(1285714);
    expect(seuilRentabilite(900000, 0)).toBeNull();
  });
  it('estime la date d’atteinte du seuil', () => {
    const r = estimationAtteinteSeuil(10000, [1000, 1000, 1000], 30);
    expect(r).toMatchObject({ atteint: false, jour: 10 });
    expect(estimationAtteinteSeuil(2000, [1000, 1500], 30)).toMatchObject({ atteint: true, jour: 2 });
  });
  it('classe les produits (matrice popularité × marge)', () => {
    const m = matriceMenu([
      { nom: 'A', quantite: 100, margeUnitaireCents: 800 },
      { nom: 'B', quantite: 100, margeUnitaireCents: 200 },
      { nom: 'C', quantite: 5, margeUnitaireCents: 900 },
      { nom: 'D', quantite: 5, margeUnitaireCents: 100 },
    ]);
    expect(m.map((x) => x.quadrant)).toEqual(['STAR', 'CHEVAL_DE_LABOUR', 'ENIGME', 'POIDS_MORT']);
  });
});

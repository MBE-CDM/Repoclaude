import { describe, expect, it } from 'vitest';
import { appliquerDecrement, besoinsIngredients, ecartInventaire, formatQuantite, parseQuantite, produitDisponible, quantiteSuggeree, statutIngredient } from '../src';

const PATE = 1, SAUCE = 2, MOZZA = 3, JAMBON = 4, CHAMPI = 5, BOITE = 20, POULET = 12;
const recetteReine = [
  { ingredientId: PATE, quantiteMilli: 1000 },
  { ingredientId: SAUCE, quantiteMilli: 80 },
  { ingredientId: MOZZA, quantiteMilli: 120 },
  { ingredientId: JAMBON, quantiteMilli: 60 },
  { ingredientId: CHAMPI, quantiteMilli: 40 },
  { ingredientId: BOITE, quantiteMilli: 1000, emporterSeulement: true },
];

describe('Décrément de stock', () => {
  it('décrémente selon la fiche recette', () => {
    const b = besoinsIngredients([{ quantite: 2, recette: recetteReine }], 'EMPORTER');
    expect(b.get(PATE)).toBe(2000);
    expect(b.get(MOZZA)).toBe(240);
    expect(b.get(BOITE)).toBe(2000);
    const stocks = appliquerDecrement(new Map([[PATE, 80000], [MOZZA, 15000]]), b);
    expect(stocks.get(PATE)).toBe(78000);
    expect(stocks.get(MOZZA)).toBe(14760);
  });
  it('ne consomme pas de boîte sur place', () => {
    const b = besoinsIngredients([{ quantite: 1, recette: recetteReine }], 'SUR_PLACE');
    expect(b.has(BOITE)).toBe(false);
  });
  it('ajoute suppléments, options et composants de formule', () => {
    const b = besoinsIngredients(
      [{ quantite: 1, recette: [], composants: [{ recette: [{ ingredientId: POULET, quantiteMilli: 150 }], extras: [{ ingredientId: MOZZA, quantiteMilli: 30 }] }] }],
      'SUR_PLACE',
    );
    expect(b.get(POULET)).toBe(150);
    expect(b.get(MOZZA)).toBe(30);
  });
  it('une annulation (quantité négative) réintègre le stock', () => {
    const b = besoinsIngredients([{ quantite: -1, recette: recetteReine }], 'EMPORTER');
    expect(b.get(PATE)).toBe(-1000);
  });
});

describe('Alertes', () => {
  const auj = new Date('2026-12-12T10:00:00Z');
  it('orange quand stock ≤ seuil, rouge en rupture', () => {
    expect(statutIngredient({ stockMilli: 5000, seuilMilli: 2000 }, auj).niveau).toBe('OK');
    expect(statutIngredient({ stockMilli: 2000, seuilMilli: 2000 }, auj).niveau).toBe('BAS');
    expect(statutIngredient({ stockMilli: 0, seuilMilli: 2000 }, auj).niveau).toBe('RUPTURE');
  });
  it('DLC à J-2', () => {
    expect(statutIngredient({ stockMilli: 1, seuilMilli: 0, dlc: '2026-12-14' }, auj).dlcProche).toBe(true);
    expect(statutIngredient({ stockMilli: 1, seuilMilli: 0, dlc: '2026-12-15' }, auj).dlcProche).toBe(false);
    expect(statutIngredient({ stockMilli: 1, seuilMilli: 0, dlc: '2026-12-11' }, auj).dlcDepassee).toBe(true);
  });
  it('produit indisponible si un ingrédient est en rupture', () => {
    const stocks = new Map([[PATE, 5000], [SAUCE, 3000], [MOZZA, 3000], [JAMBON, 0], [CHAMPI, 1000], [BOITE, 0]]);
    expect(produitDisponible(recetteReine, stocks)).toBe(false);
    stocks.set(JAMBON, 50); // moins qu'une portion (60 g)
    expect(produitDisponible(recetteReine, stocks, 'SUR_PLACE')).toBe(false);
    stocks.set(JAMBON, 600);
    expect(produitDisponible(recetteReine, stocks, 'SUR_PLACE')).toBe(true);
  });
  it('liste de courses : 2 × seuil − stock', () => {
    expect(quantiteSuggeree(1500, 4000)).toBe(6500);
    expect(quantiteSuggeree(9000, 4000)).toBe(0);
  });
  it('écart d’inventaire', () => {
    expect(ecartInventaire(5000, 4700)).toBe(-300);
  });
  it('formate et parse les quantités', () => {
    expect(formatQuantite(1500, 'KG')).toBe('1,5 kg');
    expect(formatQuantite(3000, 'PIECE')).toBe('3 pièces');
    expect(parseQuantite('0,12')).toBe(120);
    expect(parseQuantite('3')).toBe(3000);
  });
});

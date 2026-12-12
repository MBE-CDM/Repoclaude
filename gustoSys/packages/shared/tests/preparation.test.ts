import { describe, expect, it } from 'vitest';
import { niveauAttente, posteDepuisSlug, repartirParPoste, statutPrecedent, statutSuivant, transitionPermise, type Poste } from '../src/preparation';

const postes: Record<number, Poste | null> = { 1: 'PIZZA', 2: 'SANDWICH', 3: null, 4: null };
const posteDe = (id: number) => postes[id] ?? null;

describe('Répartition des commandes entre les postes', () => {
  it('envoie chaque produit au poste de sa catégorie, ignore boissons et lignes négatives', () => {
    const r = repartirParPoste([
      { produitId: 1, libelle: 'Margherita', quantite: 2, detailsJson: JSON.stringify({ supplements: [{ nom: 'Fromage' }] }), commentaire: '  bien cuite ' },
      { produitId: 2, libelle: 'Tacos M', quantite: 1, detailsJson: JSON.stringify({ options: [{ nom: 'Poulet' }, { nom: 'Algérienne' }] }) },
      { produitId: 3, libelle: 'Coca', quantite: 3, detailsJson: '{}' },
      { produitId: 1, libelle: 'Reine', quantite: -1, detailsJson: '{}' },
    ], posteDe);
    expect([...r.keys()]).toEqual(['PIZZA', 'SANDWICH']);
    expect(r.get('PIZZA')).toEqual([{ libelle: 'Margherita', quantite: 2, details: ['+ Fromage'], commentaire: 'bien cuite', formule: null }]);
    expect(r.get('SANDWICH')).toEqual([{ libelle: 'Tacos M', quantite: 1, details: ['Poulet', 'Algérienne'], commentaire: null, formule: null }]);
  });

  it('éclate une formule : chaque composant suit sa catégorie, les suppléments suivent le premier préparé', () => {
    const r = repartirParPoste([{
      produitId: 4, libelle: 'Menu Tacos', quantite: 2, commentaire: null,
      detailsJson: JSON.stringify({
        supplements: [{ nom: 'Cheddar' }],
        composants: [{ produitId: 3, libelle: 'Coca' }, { produitId: 2, libelle: 'Tacos M', options: [{ nom: 'Kebab' }] }],
      }),
    }], posteDe);
    expect(r.get('SANDWICH')).toEqual([{ libelle: 'Tacos M', quantite: 2, details: ['Kebab', '+ Cheddar'], commentaire: null, formule: 'Menu Tacos' }]);
    expect(r.has('PIZZA')).toBe(false);
  });

  it('tolère un détail illisible', () => {
    expect(repartirParPoste([{ produitId: 1, libelle: 'Reine', quantite: 1, detailsJson: 'pas du json' }], posteDe).get('PIZZA')?.[0].details).toEqual([]);
  });
});

describe('Cycle de vie d’un bon', () => {
  it('avance et recule d’un cran seulement', () => {
    expect(statutSuivant('A_PREPARER')).toBe('EN_COURS');
    expect(statutSuivant('REMIS')).toBeNull();
    expect(statutPrecedent('A_PREPARER')).toBeNull();
    expect(transitionPermise('EN_COURS', 'PRET')).toBe(true);
    expect(transitionPermise('PRET', 'EN_COURS')).toBe(true);
    expect(transitionPermise('A_PREPARER', 'PRET')).toBe(false);
    expect(transitionPermise('PRET', 'PRET')).toBe(false);
  });
  it('alerte à 10 et 15 minutes', () => {
    expect([9, 10, 14, 15].map(niveauAttente)).toEqual(['normal', 'attention', 'attention', 'retard']);
  });
  it('reconnaît les écrans par leur adresse', () => {
    expect(posteDepuisSlug('pizza')).toBe('PIZZA');
    expect(posteDepuisSlug('sandwich')).toBe('SANDWICH');
    expect(posteDepuisSlug('boissons')).toBeNull();
  });
});

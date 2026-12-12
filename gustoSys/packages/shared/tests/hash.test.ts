import { describe, expect, it } from 'vitest';
import { canonique, empreintePin, hashChaine, HASH_GENESE, verifierChaine, type MaillonChaine } from '../src/hash';

function construire(contenus: unknown[]): MaillonChaine[] {
  let prec = HASH_GENESE;
  return contenus.map((contenu, i) => {
    const hash = hashChaine(prec, contenu);
    const m = { sequence: i + 1, hashPrecedent: prec, hash, contenu };
    prec = hash;
    return m;
  });
}

describe('Chaînage des hash', () => {
  it('sérialisation canonique indépendante de l’ordre des clés', () => {
    expect(canonique({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
    expect(hashChaine(HASH_GENESE, { a: 1, b: 2 })).toBe(hashChaine(HASH_GENESE, { b: 2, a: 1 }));
  });
  it('valide une chaîne intacte', () => {
    const c = construire([{ total: 1100 }, { total: 350 }, { total: -1100 }]);
    expect(c[0].hash).toMatch(/^[0-9a-f]{64}$/);
    expect(verifierChaine(c).valide).toBe(true);
  });
  it('détecte une altération de contenu', () => {
    const c = construire([{ total: 1100 }, { total: 350 }, { total: 900 }]);
    c[1].contenu = { total: 1 };
    expect(verifierChaine(c)).toMatchObject({ valide: false, ruptureSequence: 2, raison: 'Contenu altéré' });
  });
  it('détecte une suppression (trou de séquence)', () => {
    const c = construire([{ t: 1 }, { t: 2 }, { t: 3 }]);
    c.splice(1, 1);
    expect(verifierChaine(c).valide).toBe(false);
  });
  it('détecte un recalcul frauduleux d’un maillon isolé', () => {
    const c = construire([{ t: 1 }, { t: 2 }, { t: 3 }]);
    c[1].contenu = { t: 99 };
    c[1].hash = hashChaine(c[1].hashPrecedent, c[1].contenu);
    expect(verifierChaine(c)).toMatchObject({ valide: false, ruptureSequence: 3, raison: 'Chaînage rompu' });
  });
  it('empreinte de PIN déterministe et dépendante du poivre', () => {
    expect(empreintePin('1234', 'x')).toBe(empreintePin('1234', 'x'));
    expect(empreintePin('1234', 'x')).not.toBe(empreintePin('1234', 'y'));
    expect(() => empreintePin('12a4', 'x')).toThrow();
  });
});

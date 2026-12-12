import { createHash, createHmac } from 'node:crypto';

export const HASH_GENESE = '0'.repeat(64);

/** Sérialisation canonique : clés triées récursivement, dates en ISO, pas d'espaces. */
export function canonique(valeur: unknown): string {
  if (valeur === null || valeur === undefined) return 'null';
  if (valeur instanceof Date) return JSON.stringify(valeur.toISOString());
  if (Array.isArray(valeur)) return `[${valeur.map(canonique).join(',')}]`;
  if (typeof valeur === 'object') {
    const obj = valeur as Record<string, unknown>;
    const cles = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
    return `{${cles.map((k) => `${JSON.stringify(k)}:${canonique(obj[k])}`).join(',')}}`;
  }
  return JSON.stringify(valeur);
}

export function sha256(texte: string): string {
  return createHash('sha256').update(texte, 'utf8').digest('hex');
}

/** Hash chaîné : SHA-256(hashPrécédent | contenu canonique). */
export function hashChaine(hashPrecedent: string, contenu: unknown): string {
  return sha256(`${hashPrecedent}|${canonique(contenu)}`);
}

export interface MaillonChaine {
  sequence: number;
  hashPrecedent: string;
  hash: string;
  contenu: unknown;
}

/** Vérifie une chaîne complète, ordonnée par séquence. Retourne le premier maillon cassé. */
export function verifierChaine(maillons: MaillonChaine[]): { valide: boolean; ruptureSequence: number | null; raison?: string } {
  let precedent = HASH_GENESE;
  let seqAttendue = maillons[0]?.sequence ?? 1;
  for (const m of maillons) {
    if (m.sequence !== seqAttendue) return { valide: false, ruptureSequence: m.sequence, raison: `Trou de séquence (attendu ${seqAttendue})` };
    if (m.hashPrecedent !== precedent) return { valide: false, ruptureSequence: m.sequence, raison: 'Chaînage rompu' };
    if (hashChaine(m.hashPrecedent, m.contenu) !== m.hash) return { valide: false, ruptureSequence: m.sequence, raison: 'Contenu altéré' };
    precedent = m.hash;
    seqAttendue++;
  }
  return { valide: true, ruptureSequence: null };
}

export function signerHmac(secret: string, texte: string): string {
  return createHmac('sha256', secret).update(texte, 'utf8').digest('hex');
}

/** Empreinte d'un PIN : HMAC-SHA256 avec un poivre secret (permet l'unicité et résiste au vol de la base). */
export function empreintePin(pin: string, poivre: string): string {
  if (!/^\d{4}$/.test(pin)) throw new Error('Le PIN doit comporter 4 chiffres');
  return signerHmac(poivre, `pin:${pin}`);
}

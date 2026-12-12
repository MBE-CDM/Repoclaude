/**
 * Tous les montants sont des entiers en centimes. Aucune opération monétaire
 * ne doit passer par un nombre à virgule flottante stocké.
 */
const NBSP = ' ';

export function assertCentimes(n: number, nom = 'montant'): void {
  if (!Number.isInteger(n)) throw new Error(`${nom} doit être un entier en centimes (reçu ${n})`);
}

/** Division entière arrondie au plus proche, demi vers l'infini (arrondi commercial), signe géré. */
export function divArrondi(numerateur: number, denominateur: number): number {
  if (!Number.isInteger(numerateur) || !Number.isInteger(denominateur)) {
    throw new Error('divArrondi attend des entiers');
  }
  if (denominateur === 0) throw new Error('Division par zéro');
  const signe = Math.sign(numerateur) * Math.sign(denominateur);
  const n = Math.abs(numerateur);
  const d = Math.abs(denominateur);
  const q = Math.floor((2 * n + d) / (2 * d));
  return signe * q || 0;
}

/** 1250 → « 12,50 € » (espace insécable, séparateur des milliers). */
export function formatEuro(cents: number, opts: { signe?: boolean } = {}): string {
  assertCentimes(cents);
  const negatif = cents < 0;
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const cts = (abs % 100).toString().padStart(2, '0');
  const prefixe = negatif ? '−' : opts.signe && cents > 0 ? '+' : '';
  return `${prefixe}${euros},${cts}${NBSP}€`;
}

/** Format sans le symbole, pour les CSV : 1250 → « 12,50 ». */
export function formatDecimal(cents: number): string {
  assertCentimes(cents);
  const negatif = cents < 0;
  const abs = Math.abs(cents);
  return `${negatif ? '-' : ''}${Math.floor(abs / 100)},${(abs % 100).toString().padStart(2, '0')}`;
}

/** Saisie utilisateur « 12,5 » / « 12.50 » / « 12 » → 1250. Retourne null si invalide. */
export function parseEuro(saisie: string): number | null {
  const s = saisie.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{0,2})?$/.test(s)) return null;
  const negatif = s.startsWith('-');
  const [ent, dec = ''] = s.replace('-', '').split('.');
  const cents = parseInt(ent, 10) * 100 + parseInt(dec.padEnd(2, '0') || '0', 10);
  return negatif ? -cents : cents;
}

/** Taux en points de base : 1000 → « 10 % », 550 → « 5,5 % ». */
export function formatTaux(bp: number): string {
  const entier = Math.trunc(bp / 100);
  const reste = Math.abs(bp % 100);
  const dec = reste === 0 ? '' : ',' + reste.toString().padStart(2, '0').replace(/0$/, '');
  return `${entier}${dec}${NBSP}%`;
}

/** Saisie « 5,5 » → 550 bp. */
export function parseTaux(saisie: string): number | null {
  const s = saisie.trim().replace(/\s|%/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [ent, dec = ''] = s.split('.');
  return parseInt(ent, 10) * 100 + parseInt(dec.padEnd(2, '0') || '0', 10);
}

/**
 * Répartit un montant entier proportionnellement à des poids entiers
 * (méthode du plus fort reste) : la somme des parts vaut exactement le total.
 */
export function repartir(total: number, poids: number[]): number[] {
  assertCentimes(total, 'total');
  if (poids.length === 0) return [];
  const somme = poids.reduce((a, b) => a + b, 0);
  if (somme === 0) {
    // Répartition égale
    const base = Math.trunc(total / poids.length);
    const parts = poids.map(() => base);
    let reste = total - base * poids.length;
    for (let i = 0; reste !== 0; i = (i + 1) % parts.length) {
      parts[i] += Math.sign(reste);
      reste -= Math.sign(reste);
    }
    return parts;
  }
  const signe = Math.sign(total) || 1;
  const abs = Math.abs(total);
  // Calcul entier : quotient et reste de abs × poids / somme (aucun flottant).
  const parts = poids.map((p) => divEntiere(abs * p, somme));
  const restes = poids.map((p, i) => abs * p - parts[i] * somme);
  let reste = abs - parts.reduce((a, b) => a + b, 0);
  const ordre = restes.map((r, i) => ({ i, r })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; reste > 0; k++, reste--) parts[ordre[k % ordre.length].i] += 1;
  return parts.map((p) => p * signe);
}

/** Division entière exacte (plancher) pour des entiers positifs. */
export function divEntiere(a: number, b: number): number {
  let q = Math.floor(a / b);
  if (q * b > a) q -= 1;
  else if ((q + 1) * b <= a) q += 1;
  return q;
}

import type { FictionalSecurity } from '@/data/types';

/** Générateur pseudo-aléatoire déterministe : les mêmes cours fictifs pour tout le monde, chaque jour. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Tirage normal (Box-Muller). */
function normal(rand: () => number): number {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export const DAY_MS = 86_400_000;
/** Jour 0 du marché fictif. */
export const MARKET_EPOCH = Date.UTC(2026, 0, 1);

export function dayIndex(date: Date | number = Date.now()): number {
  const t = typeof date === 'number' ? date : date.getTime();
  return Math.max(0, Math.floor((t - MARKET_EPOCH) / DAY_MS));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Historique fictif des cours de clôture, du jour 0 jusqu'au jour `untilDay` inclus. */
export function priceHistory(sec: FictionalSecurity, untilDay: number): number[] {
  const rand = mulberry32(hash(sec.ticker));
  const out: number[] = [];
  let p = sec.basePrice;
  for (let d = 0; d <= untilDay; d++) {
    // Légère dérive positive, rappel vers le prix de base pour éviter les valeurs extrêmes.
    const drift = 0.0002 + 0.002 * Math.log(sec.basePrice / p);
    p = p * Math.exp(drift + sec.volatility * normal(rand));
    out.push(round2(p));
  }
  return out;
}

export function priceOn(sec: FictionalSecurity, day: number): number {
  const h = priceHistory(sec, day);
  return h[h.length - 1];
}

export function dailyChange(sec: FictionalSecurity, day: number): number {
  if (day === 0) return 0;
  const h = priceHistory(sec, day);
  return (h[h.length - 1] - h[h.length - 2]) / h[h.length - 2];
}

/**
 * Cours « en séance » fictif : on avance de la clôture d'hier vers celle du jour au fil de la journée,
 * avec un léger bruit qui change toutes les 5 minutes.
 */
export function livePrice(sec: FictionalSecurity, now: number = Date.now()): number {
  const d = dayIndex(now);
  const h = priceHistory(sec, d);
  const close = h[h.length - 1];
  const prev = h.length > 1 ? h[h.length - 2] : sec.basePrice;
  const frac = Math.min(1, Math.max(0, (now - (MARKET_EPOCH + d * DAY_MS)) / DAY_MS));
  const slot = Math.floor(now / 300_000);
  const noise = (mulberry32(hash(sec.ticker) ^ slot)() - 0.5) * sec.volatility * 0.6;
  return round2((prev + (close - prev) * frac) * (1 + noise));
}

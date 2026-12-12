export const FUSEAU = 'Europe/Paris';

function parts(d: Date) {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: FUSEAU,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short',
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

/** Jour comptable à Paris : « 2026-12-12 ». */
export function jourParis(d: Date | string | number = new Date()): string {
  const o = parts(new Date(d));
  return `${o.year}-${o.month}-${o.day}`;
}

/** Mois comptable à Paris : « 2026-12 ». */
export function moisParis(d: Date | string | number = new Date()): string {
  return jourParis(d).slice(0, 7);
}

/** Heure (0–23) à Paris. */
export function heureParis(d: Date | string | number): number {
  return parseInt(parts(new Date(d)).hour, 10);
}

/** Jour de la semaine à Paris (0 = dimanche). */
export function jourSemaineParis(d: Date | string | number): number {
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts(new Date(d)).weekday);
}

/** « 12/12/2026 » */
export function formatDate(d: Date | string | number): string {
  const o = parts(new Date(d));
  return `${o.day}/${o.month}/${o.year}`;
}

/** « 12/12/2026 19:42 » */
export function formatDateHeure(d: Date | string | number, secondes = false): string {
  const o = parts(new Date(d));
  return `${o.day}/${o.month}/${o.year} ${o.hour}:${o.minute}${secondes ? ':' + o.second : ''}`;
}

/** « 2026-12-12 » → « 12/12/2026 » */
export function formatJour(jour: string): string {
  const [a, m, j] = jour.split('-');
  return j ? `${j}/${m}/${a}` : m ? `${m}/${a}` : a;
}

/** Différence en jours calendaires entre deux jours « AAAA-MM-JJ ». */
export function ecartJours(de: string, a: string): number {
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((t(a) - t(de)) / 86_400_000);
}

/** Ajoute n jours à un jour « AAAA-MM-JJ ». */
export function ajouterJours(jour: string, n: number): string {
  const d = new Date(Date.UTC(+jour.slice(0, 4), +jour.slice(5, 7) - 1, +jour.slice(8, 10) + n));
  return d.toISOString().slice(0, 10);
}

export function nbJoursDansMois(mois: string): number {
  return new Date(Date.UTC(+mois.slice(0, 4), +mois.slice(5, 7), 0)).getUTCDate();
}

/**
 * Instant UTC correspondant à minuit (heure de Paris) d'un jour donné.
 * Sert à borner les requêtes par jour comptable.
 */
export function debutJourParis(jour: string): Date {
  // On part de midi UTC et on corrige du décalage Paris de ce jour-là.
  const midi = new Date(`${jour}T12:00:00Z`);
  const h = heureParis(midi); // 13 (hiver) ou 14 (été)
  const decalage = h - 12;
  return new Date(Date.UTC(+jour.slice(0, 4), +jour.slice(5, 7) - 1, +jour.slice(8, 10), -decalage));
}

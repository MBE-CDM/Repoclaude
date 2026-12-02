/**
 * Dates dans le fuseau de la boutique (Maroc par défaut).
 * Le serveur (Vercel) tourne en UTC : « aujourd'hui » doit être calculé
 * dans le fuseau local, sinon le CA du jour serait décalé.
 */
export const SHOP_TIMEZONE = process.env.SHOP_TIMEZONE ?? "Africa/Casablanca";

function partsIn(date: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { y: +p.year!, m: +p.month!, d: +p.day!, h: +p.hour!, mi: +p.minute!, s: +p.second! };
}

/** Décalage (ms) du fuseau par rapport à UTC à un instant donné. */
function offsetMs(date: Date, timeZone: string): number {
  const p = partsIn(date, timeZone);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}

function zonedMidnight(y: number, m: number, d: number, timeZone: string): Date {
  const guess = new Date(Date.UTC(y, m - 1, d));
  return new Date(guess.getTime() - offsetMs(guess, timeZone));
}

export function startOfToday(now = new Date(), timeZone = SHOP_TIMEZONE): Date {
  const p = partsIn(now, timeZone);
  return zonedMidnight(p.y, p.m, p.d, timeZone);
}

export function startOfMonth(now = new Date(), timeZone = SHOP_TIMEZONE): Date {
  const p = partsIn(now, timeZone);
  return zonedMidnight(p.y, p.m, 1, timeZone);
}

const dateTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: SHOP_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: SHOP_TIMEZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** « 02/12/2026 14:05 » */
export const formatDateTime = (d: Date) => dateTimeFormatter.format(d);
/** « 2 décembre 2026 » */
export const formatDate = (d: Date) => dateFormatter.format(d);

/** « 2026-12-31 » (champ date) → instant de début (ou de fin) de journée dans le fuseau boutique. */
export function dateInputToInstant(value: string, endOfDay = false, timeZone = SHOP_TIMEZONE): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!endOfDay) return zonedMidnight(y, mo, d, timeZone);
  const next = new Date(Date.UTC(y, mo - 1, d + 1));
  return new Date(
    zonedMidnight(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), timeZone).getTime() - 1,
  );
}

/** Instant → « 2026-12-31 » dans le fuseau boutique (valeur d'un champ date). */
export function toDateInput(date: Date, timeZone = SHOP_TIMEZONE): string {
  const p = partsIn(date, timeZone);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

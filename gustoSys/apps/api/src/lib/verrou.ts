/**
 * File d'exécution séquentielle (mutex en mémoire) : garantit que deux écritures
 * chaînées (tickets, audit, clôtures) ne lisent jamais le même « dernier hash ».
 */
const files = new Map<string, Promise<unknown>>();

export function sequentiel<T>(cle: string, fn: () => Promise<T>): Promise<T> {
  const precedent = files.get(cle) ?? Promise.resolve();
  const suivant = precedent.catch(() => undefined).then(fn);
  files.set(cle, suivant.catch(() => undefined));
  return suivant;
}

const CLE_JETON = 'gusto:jeton';

export class ApiErreur extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

/** Erreur réseau (pas de réponse du serveur) : déclenche le mode hors ligne. */
export class ErreurReseau extends Error {
  constructor() {
    super('Serveur injoignable');
  }
}

export const jeton = {
  lire: () => localStorage.getItem(CLE_JETON),
  ecrire: (j: string | null) => (j ? localStorage.setItem(CLE_JETON, j) : localStorage.removeItem(CLE_JETON)),
};

let surSessionExpiree: (() => void) | null = null;
export function quandSessionExpiree(fn: () => void) {
  surSessionExpiree = fn;
}

export async function api<T = unknown>(chemin: string, opts: { methode?: string; corps?: unknown; formulaire?: FormData; signal?: AbortSignal } = {}): Promise<T> {
  const entetes: Record<string, string> = {};
  const j = jeton.lire();
  if (j) entetes.Authorization = `Bearer ${j}`;
  if (opts.corps !== undefined) entetes['Content-Type'] = 'application/json';
  let rep: Response;
  try {
    rep = await fetch(`/api${chemin}`, {
      method: opts.methode ?? (opts.corps !== undefined || opts.formulaire ? 'POST' : 'GET'),
      headers: entetes,
      body: opts.formulaire ?? (opts.corps !== undefined ? JSON.stringify(opts.corps) : undefined),
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ErreurReseau();
  }
  if (rep.status === 204) return undefined as T;
  const type = rep.headers.get('content-type') ?? '';
  const donnees = type.includes('application/json') ? await rep.json() : await rep.text();
  if (!rep.ok) {
    if (rep.status === 401 && j && chemin !== '/auth/login') surSessionExpiree?.();
    // 502/503/504 : le proxy de dev ne joint pas l'API → assimilé à une coupure réseau
    if (rep.status >= 502 && rep.status <= 504) throw new ErreurReseau();
    const msg = typeof donnees === 'object' && donnees?.erreur ? donnees.erreur : `Erreur ${rep.status}`;
    throw new ApiErreur(rep.status, msg, typeof donnees === 'object' ? donnees.details : undefined);
  }
  return donnees as T;
}

/** Téléchargement authentifié (CSV, PDF, archives). */
export async function telecharger(chemin: string, nomFichier?: string) {
  const rep = await fetch(`/api${chemin}`, { headers: { Authorization: `Bearer ${jeton.lire() ?? ''}` } });
  if (!rep.ok) {
    const d = await rep.json().catch(() => ({}));
    throw new ApiErreur(rep.status, d.erreur ?? `Erreur ${rep.status}`);
  }
  const blob = await rep.blob();
  const nom = nomFichier ?? rep.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'export';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** URL d'un fichier protégé (justificatif) ouvrable dans un nouvel onglet. */
export function urlProtegee(chemin: string) {
  return `/api${chemin}?jeton=${encodeURIComponent(jeton.lire() ?? '')}`;
}

export function messageErreur(e: unknown): string {
  if (e instanceof ErreurReseau) return 'Serveur injoignable : vérifiez la connexion.';
  if (e instanceof ApiErreur) {
    const d = e.details as { fieldErrors?: Record<string, string[]>; formErrors?: string[] } | undefined;
    const champs = d?.fieldErrors ? Object.entries(d.fieldErrors).map(([k, v]) => `${k} : ${v.join(', ')}`) : [];
    const forme = d?.formErrors ?? [];
    return [e.message, ...forme, ...champs].join(' — ');
  }
  return (e as Error)?.message ?? 'Erreur inconnue';
}

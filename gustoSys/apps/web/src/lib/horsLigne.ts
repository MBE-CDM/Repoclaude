import { get, set } from 'idb-keyval';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { jourParis } from '@gustosys/shared';
import { api, ErreurReseau } from './api';
import type { Catalogue, SessionCaisse } from './types';

/**
 * Mode hors ligne : le catalogue et la session de caisse sont mis en cache (IndexedDB),
 * les ventes sont mises en file locale puis synchronisées (idempotence par clientUuid).
 */

export interface TicketEnFile {
  clientUuid: string;
  corps: Record<string, unknown>;
  creeLe: string;
  numeroProvisoire: string;
  totalTtcCents: number;
  tentatives: number;
  erreur?: string;
}

const auditeurs = new Set<() => void>();
let etat = { enLigne: typeof navigator === 'undefined' ? true : navigator.onLine, file: [] as TicketEnFile[], rejets: [] as TicketEnFile[], synchro: false };

function emettre(maj: Partial<typeof etat>) {
  etat = { ...etat, ...maj };
  auditeurs.forEach((f) => f());
}

export function useReseau() {
  return useSyncExternalStore(
    (f) => {
      auditeurs.add(f);
      return () => auditeurs.delete(f);
    },
    () => etat,
  );
}

export function signalerEnLigne(enLigne: boolean) {
  if (etat.enLigne !== enLigne) emettre({ enLigne });
}

export async function chargerFile() {
  emettre({ file: (await get<TicketEnFile[]>('file-tickets')) ?? [], rejets: (await get<TicketEnFile[]>('rejets-tickets')) ?? [] });
}

async function ecrireFile(file: TicketEnFile[], rejets = etat.rejets) {
  await set('file-tickets', file);
  await set('rejets-tickets', rejets);
  emettre({ file, rejets });
}

export async function mettreEnFile(t: Omit<TicketEnFile, 'tentatives'>) {
  await ecrireFile([...etat.file, { ...t, tentatives: 0 }]);
}

export async function oublierRejet(uuid: string) {
  await ecrireFile(etat.file, etat.rejets.filter((r) => r.clientUuid !== uuid));
}

/** N° de commande provisoire attribué hors ligne (le n° définitif est donné à la synchronisation). */
export async function numeroProvisoire(): Promise<string> {
  const cle = `compteur-hl:${jourParis()}`;
  const n = ((await get<number>(cle)) ?? 0) + 1;
  await set(cle, n);
  return `H-${n}`;
}

export async function synchroniser(): Promise<{ envoyes: number; restants: number }> {
  if (etat.synchro || etat.file.length === 0) return { envoyes: 0, restants: etat.file.length };
  emettre({ synchro: true });
  try {
    const lot = etat.file.slice(0, 100);
    const r = await api<{ resultats: { clientUuid: string; ok: boolean; erreur?: string; definitif?: boolean }[] }>('/caisse/sync', {
      corps: { tickets: lot.map((t) => ({ ...t.corps, horsLigne: true })) },
    });
    signalerEnLigne(true);
    const parUuid = new Map(r.resultats.map((x) => [x.clientUuid, x]));
    const restants: TicketEnFile[] = [];
    const rejets = [...etat.rejets];
    let envoyes = 0;
    for (const t of etat.file) {
      const res = parUuid.get(t.clientUuid);
      if (!res) restants.push(t);
      else if (res.ok) envoyes++;
      else if (res.definitif) rejets.push({ ...t, erreur: res.erreur });
      else restants.push({ ...t, tentatives: t.tentatives + 1, erreur: res.erreur });
    }
    await ecrireFile(restants, rejets);
    return { envoyes, restants: restants.length };
  } catch (e) {
    if (e instanceof ErreurReseau) signalerEnLigne(false);
    return { envoyes: 0, restants: etat.file.length };
  } finally {
    emettre({ synchro: false });
  }
}

export const cache = {
  catalogue: {
    lire: () => get<Catalogue>('catalogue'),
    ecrire: (c: Catalogue) => set('catalogue', c),
  },
  session: {
    lire: () => get<SessionCaisse | null>('session-caisse'),
    ecrire: (s: SessionCaisse | null) => set('session-caisse', s),
  },
};

/** Surveille le réseau et synchronise la file automatiquement. */
export function useSynchronisationAuto(actif: boolean) {
  const [, forcer] = useState(0);
  useEffect(() => {
    chargerFile();
    const enLigne = () => {
      signalerEnLigne(true);
      synchroniser();
    };
    const horsLigne = () => signalerEnLigne(false);
    window.addEventListener('online', enLigne);
    window.addEventListener('offline', horsLigne);
    return () => {
      window.removeEventListener('online', enLigne);
      window.removeEventListener('offline', horsLigne);
    };
  }, []);
  useEffect(() => {
    if (!actif) return;
    const t = setInterval(async () => {
      if (etat.file.length) await synchroniser();
      else {
        // Sonde légère pour détecter le retour du réseau.
        try {
          await api('/sante');
          signalerEnLigne(true);
        } catch {
          signalerEnLigne(false);
        }
      }
      forcer((n) => n + 1);
    }, 15_000);
    return () => clearInterval(t);
  }, [actif]);
}

export function nouvelUuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

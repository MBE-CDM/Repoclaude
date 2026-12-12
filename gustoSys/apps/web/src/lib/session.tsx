import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { aPermission, type Permission } from '@gustosys/shared';
import { api, jeton, quandSessionExpiree } from './api';
import type { Utilisateur } from './types';

interface ContexteSession {
  utilisateur: Utilisateur | null;
  connexion: (pin: string) => Promise<Utilisateur>;
  deconnexion: () => void;
  peut: (p: Permission) => boolean;
}

const Ctx = createContext<ContexteSession | null>(null);
const CLE_UTILISATEUR = 'gusto:utilisateur';

export function FournisseurSession({ children }: { children: ReactNode }) {
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(() => {
    try {
      return jeton.lire() ? JSON.parse(localStorage.getItem(CLE_UTILISATEUR) ?? 'null') : null;
    } catch {
      return null;
    }
  });

  const deconnexion = useCallback(() => {
    jeton.ecrire(null);
    localStorage.removeItem(CLE_UTILISATEUR);
    setUtilisateur(null);
  }, []);

  useEffect(() => quandSessionExpiree(deconnexion), [deconnexion]);

  const connexion = useCallback(async (pin: string) => {
    const r = await api<{ jeton: string; utilisateur: Utilisateur }>('/auth/login', { corps: { pin } });
    jeton.ecrire(r.jeton);
    localStorage.setItem(CLE_UTILISATEUR, JSON.stringify(r.utilisateur));
    setUtilisateur(r.utilisateur);
    return r.utilisateur;
  }, []);

  const valeur = useMemo(
    () => ({ utilisateur, connexion, deconnexion, peut: (p: Permission) => aPermission(utilisateur?.role, p) }),
    [utilisateur, connexion, deconnexion],
  );
  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>;
}

export function useSession() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSession hors FournisseurSession');
  return c;
}

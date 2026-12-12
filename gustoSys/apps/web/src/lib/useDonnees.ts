import { useCallback, useEffect, useRef, useState } from 'react';
import { api, messageErreur } from './api';

/** Chargement d'une ressource API avec rechargement manuel. */
export function useDonnees<T>(chemin: string | null, deps: unknown[] = []) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);
  const courant = useRef(0);

  const recharger = useCallback(async () => {
    if (!chemin) return;
    const n = ++courant.current;
    setChargement(true);
    try {
      const d = await api<T>(chemin);
      if (n === courant.current) {
        setDonnees(d);
        setErreur(null);
      }
    } catch (e) {
      if (n === courant.current) setErreur(messageErreur(e));
    } finally {
      if (n === courant.current) setChargement(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chemin, ...deps]);

  useEffect(() => {
    recharger();
  }, [recharger]);

  return { donnees, erreur, chargement, recharger, setDonnees };
}

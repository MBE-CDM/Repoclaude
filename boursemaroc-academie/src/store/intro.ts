import { create } from 'zustand';

/**
 * Introduction vue pendant cette ouverture de l'application.
 * Volontairement non persisté : la page d'accueil bleue s'affiche à chaque lancement.
 */
export const useIntro = create<{ seen: boolean; markSeen: () => void }>()((set) => ({
  seen: false,
  markSeen: () => set({ seen: true }),
}));

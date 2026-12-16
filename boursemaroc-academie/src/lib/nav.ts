import { router, type Href } from 'expo-router';

/** Retour arrière, ou écran de repli si la page a été ouverte directement (lien web, notification). */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/**
 * Images servies telles quelles (sans passer par l'optimiseur Next.js) :
 *  - SVG de démonstration ;
 *  - photos Unsplash, déjà redimensionnées par leur CDN (et l'API Unsplash
 *    impose d'afficher les images depuis images.unsplash.com).
 */
export function skipOptimization(url: string): boolean {
  return url.endsWith(".svg") || url.startsWith("https://images.unsplash.com/");
}

/** Version plus légère d'une photo Unsplash (vignettes). */
export function sizedImage(url: string, width: number): string {
  if (!url.startsWith("https://images.unsplash.com/")) return url;
  const u = new URL(url);
  u.searchParams.set("w", String(width));
  u.searchParams.set("h", String(Math.round(width * 1.25)));
  return u.toString();
}

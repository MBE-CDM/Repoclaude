/**
 * Signature des requêtes CMI (Centre Monétique Interbancaire), « hashAlgorithm=ver3 » :
 * paramètres triés par nom (insensible à la casse), valeurs échappées (\ et |), jointes par « | »,
 * suivies de la clé du magasin ; SHA-512 puis Base64.
 * À valider avec le kit d'intégration remis par CMI lors de l'affiliation commerçant.
 */
const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/\|/g, '\\|');

export async function cmiHash(params: Record<string, string>, storeKey: string): Promise<string> {
  const keys = Object.keys(params)
    .filter((k) => !['hash', 'encoding'].includes(k.toLowerCase()))
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const plain = keys.map((k) => esc(params[k] ?? '')).join('|') + '|' + esc(storeKey);
  const digest = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(plain));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

/** Comparaison en temps constant. */
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/**
 * Utilitaires liés à la requête HTTP (IP client, contrôle d'origine anti-CSRF).
 */

/** IP du client (derrière un proxy type Vercel : premier x-forwarded-for). */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "unknown";
}

/**
 * Protection CSRF pour les routes API qui modifient des données (POST/PUT/PATCH/DELETE).
 * Les Server Actions de Next.js et les endpoints Auth.js sont déjà protégés ;
 * ce contrôle s'applique aux Route Handlers maison (`app/api/...`).
 * Refuse toute requête dont l'en-tête Origin ne correspond pas à l'hôte.
 * À NE PAS utiliser pour les callbacks serveur-à-serveur (ex. CMI), qui sont
 * authentifiés par signature.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * N'accepte que des chemins relatifs internes pour les redirections post-connexion
 * (protection contre les redirections ouvertes : "//evil.com", "https://...").
 */
export function safeCallbackUrl(value: unknown, fallback = "/"): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return fallback;
  }
  return value;
}

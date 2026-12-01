/** Messages d'erreur d'authentification affichés à l'utilisateur (FR). */
export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: "Email ou mot de passe incorrect.",
  rate_limited: "Trop de tentatives de connexion. Veuillez réessayer dans 15 minutes.",
  account_disabled: "Ce compte est désactivé. Contactez le service client.",
  not_staff: "Cet espace est réservé à l'équipe de la boutique.",
  forbidden: "Vous n'avez pas les droits nécessaires pour accéder à cette page.",
  default: "Une erreur est survenue. Veuillez réessayer.",
};

export function authErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return AUTH_ERROR_MESSAGES[code] ?? AUTH_ERROR_MESSAGES.default!;
}

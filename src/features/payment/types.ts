/**
 * Interface commune des passerelles de paiement.
 * Ajouter une passerelle (Stripe, PayZone…) = implémenter `PaymentGateway`
 * et la déclarer dans `index.ts`. Aucune donnée de carte ne transite par
 * notre serveur : le client saisit sa carte sur la page hébergée de la banque.
 */
export type PaymentRequest = {
  reference: string; // identifiant unique de la tentative (oid)
  amount: number; // centimes MAD
  email: string;
  phone?: string | null;
  fullName: string;
  address: { line1: string; city: string; postalCode: string; country: string };
  okUrl: string;
  failUrl: string;
  callbackUrl: string;
  shopUrl: string;
};

/** Formulaire à soumettre automatiquement (POST) vers la page de paiement hébergée. */
export type RedirectForm = { url: string; fields: Record<string, string> };

export type CallbackResult = {
  /** Signature valide : la notification vient bien de la banque. */
  valid: boolean;
  approved: boolean;
  reference: string;
  transactionId: string | null;
  amount: number | null; // centimes
  /** Réponse brute filtrée (sans aucune donnée de carte). */
  raw: Record<string, string>;
  errorMessage: string | null;
};

export interface PaymentGateway {
  id: string;
  createRedirect(req: PaymentRequest): RedirectForm;
  parseCallback(params: Record<string, string>): CallbackResult;
  /** Corps de réponse attendu par la banque après traitement du callback. */
  callbackResponse(outcome: "accepted" | "refused" | "invalid"): string;
}

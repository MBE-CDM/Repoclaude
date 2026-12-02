import "server-only";

import { createCmiGateway } from "@/features/payment/cmi";
import type { PaymentGateway } from "@/features/payment/types";

/**
 * Passerelle active. Mode test CMI : CMI_TEST_MODE="true" (sandbox).
 * Simulateur local (développement / tests automatiques, jamais en production
 * réelle) : CMI_SIMULATOR="true" remplace la page CMI par /api/paiement/simulateur.
 */
export const isTestMode = () => process.env.CMI_TEST_MODE !== "false";
export const isSimulator = () => process.env.CMI_SIMULATOR === "true" && isTestMode();

export function siteUrl(): string {
  return (process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
    /\/$/,
    "",
  );
}

export function getGateway(): PaymentGateway {
  const clientId = process.env.CMI_CLIENT_ID;
  const storeKey = process.env.CMI_STORE_KEY;
  if (!clientId || !storeKey) throw new Error("CMI_CLIENT_ID et CMI_STORE_KEY doivent être configurés.");
  const gatewayUrl = isSimulator()
    ? `${siteUrl()}/api/paiement/simulateur`
    : isTestMode()
      ? (process.env.CMI_GATEWAY_URL_TEST ?? "https://testpayment.cmi.co.ma/fim/est3Dgate")
      : (process.env.CMI_GATEWAY_URL_PROD ?? "https://payment.cmi.co.ma/fim/est3Dgate");
  return createCmiGateway({ clientId, storeKey, gatewayUrl });
}

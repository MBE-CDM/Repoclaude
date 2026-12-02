import { NextResponse } from "next/server";

import { siteUrl } from "@/features/payment";

/**
 * Retour navigateur depuis la page de paiement (CMI fait un POST vers okUrl / failUrl).
 * On ne se fie PAS à ces paramètres : on redirige vers une page qui lit le statut
 * réel de la commande en base (mis à jour par le callback serveur).
 */
export const dynamic = "force-dynamic";

function redirect(request: Request) {
  const url = new URL(request.url);
  const n = url.searchParams.get("n") ?? "";
  const t = url.searchParams.get("t") ?? "";
  const page = url.searchParams.get("statut") === "ok" ? "confirmation" : "echec";
  return NextResponse.redirect(
    `${siteUrl()}/commande/${page}?n=${encodeURIComponent(n)}&t=${encodeURIComponent(t)}`,
    303,
  );
}

export const GET = redirect;
export const POST = redirect;

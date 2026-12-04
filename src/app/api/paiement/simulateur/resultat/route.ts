import crypto from "node:crypto";

import { isSimulator } from "@/features/payment";
import { cmiHash } from "@/features/payment/cmi";

/**
 * Simulateur : envoie le callback signé (comme le ferait CMI) puis renvoie
 * le navigateur vers okUrl / failUrl. Développement et tests uniquement.
 */
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export async function POST(request: Request) {
  if (!isSimulator()) return new Response("Simulateur désactivé", { status: 404 });
  const form = Object.fromEntries([...(await request.formData()).entries()].map(([k, v]) => [k, String(v)]));
  const { HASH: _h, outcome, otp, ...sent } = form;
  // 3D Secure simulé : code à 6 chiffres, « 000000 » = échec d'authentification
  const otpOk = otp === undefined || (/^\d{6}$/.test(otp) && otp !== "000000");
  const approved = outcome === "approved" && otpOk;
  const params: Record<string, string> = {
    ...sent,
    Response: approved ? "Approved" : "Declined",
    ProcReturnCode: approved ? "00" : "05",
    ErrMsg: approved ? "" : "Transaction refusée (simulation)",
    TransId: `SIM${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
    AuthCode: approved ? "123456" : "",
    mdStatus: otpOk ? "1" : "0",
  };
  params.HASH = cmiHash(params, process.env.CMI_STORE_KEY ?? "");

  const callback = await fetch(sent.callbackUrl!, { method: "POST", body: new URLSearchParams(params) })
    .then((r) => r.text())
    .catch(() => "ERREUR");
  const target = approved && callback === "ACTION=POSTAUTH" ? sent.okUrl! : sent.failUrl!;
  const hidden = Object.entries(params)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join("");
  return new Response(
    `<!doctype html><html><body><form id="f" method="post" action="${esc(target)}">${hidden}</form><script>document.getElementById("f").submit()</script></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

import "server-only";
import dns from "node:dns/promises";
import net from "node:net";

/**
 * Téléchargement d'un fichier distant à partir d'une URL fournie par un
 * utilisateur (import d'image fournisseur), protégé contre le SSRF :
 *  - http/https uniquement, ports standard ;
 *  - refus des adresses privées, locales, link-local (métadonnées cloud 169.254.x)…
 *  - redirections suivies manuellement (3 max) et revalidées à chaque saut ;
 *  - délai et taille maximale.
 */
export class SafeFetchError extends Error {}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError("Lien invalide.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new SafeFetchError("Seuls les liens http(s) sont acceptés.");
  if (url.port && !["80", "443"].includes(url.port)) throw new SafeFetchError("Port non autorisé.");
  if (url.username || url.password) throw new SafeFetchError("Lien invalide.");
  const host = url.hostname.replace(/^\[|\]$/g, ""); // IPv6 littérale : [::1] → ::1
  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await dns.lookup(host, { all: true }).catch(() => {
        throw new SafeFetchError("Site introuvable.");
      });
  if (addresses.some((a) => isPrivateIp(a.address))) throw new SafeFetchError("Adresse non autorisée.");
  return url;
}

export async function safeFetchBuffer(
  rawUrl: string,
  { maxBytes = 10 * 1024 * 1024, timeoutMs = 15_000, accept = "image/*" } = {},
): Promise<{ buffer: Buffer; contentType: string }> {
  let current = rawUrl;
  for (let hop = 0; hop < 4; hop++) {
    const url = await assertPublicUrl(current);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: accept, "User-Agent": "Mozilla/5.0 (compatible; BoutiqueImageImport/1.0)" },
    }).catch((e: unknown) => {
      throw new SafeFetchError(
        e instanceof Error && e.name === "TimeoutError"
          ? "Le site ne répond pas."
          : "Téléchargement impossible.",
      );
    });

    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, url).toString();
      continue;
    }
    if (!res.ok || !res.body) throw new SafeFetchError(`Le site a répondu avec une erreur (${res.status}).`);

    const contentType = res.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (accept === "image/*" && !contentType.startsWith("image/")) {
      throw new SafeFetchError("Ce lien ne pointe pas vers une image.");
    }
    if (Number(res.headers.get("content-length") ?? 0) > maxBytes)
      throw new SafeFetchError("Fichier trop volumineux.");

    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new SafeFetchError("Fichier trop volumineux.");
      }
      chunks.push(value);
    }
    return { buffer: Buffer.concat(chunks), contentType };
  }
  throw new SafeFetchError("Trop de redirections.");
}

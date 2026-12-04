/**
 * Constitue la collection photo de démonstration à partir de l'API officielle Unsplash.
 *   npx tsx scripts/fetch-unsplash-collection.ts
 *
 * - 1 recherche par catégorie (9 requêtes) : respecte la limite de 50 requêtes/heure
 *   d'une application Unsplash en mode démo ;
 * - jusqu'à 2 photos par produit (une par couleur), au format portrait ;
 * - conformément aux règles de l'API : images affichées depuis images.unsplash.com
 *   (pas de copie), photographe crédité, téléchargement signalé (download_location).
 * Résultat : prisma/data/unsplash-collection.json, utilisé par le seed.
 *
 * La clé (Access Key) n'est jamais dans le code : en session cloud elle est injectée
 * par le proxy réseau ; en local, définir UNSPLASH_ACCESS_KEY.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const QUERIES: Record<string, string> = {
  "pull-demi-zip": "men half zip knit sweater",
  pulls: "men knit sweater outfit",
  chemises: "men shirt outfit",
  pantalons: "men trousers outfit",
  vestes: "men bomber jacket outfit",
  survetements: "men tracksuit outfit",
  polos: "men polo shirt outfit",
  shorts: "men shorts outfit",
  tshirts: "men t-shirt outfit",
};

type Photo = {
  id: string;
  alt_description: string | null;
  urls: { raw: string };
  links: { html: string; download_location: string };
  user: { name: string; links: { html: string } };
  premium?: boolean;
  plus?: boolean;
};

function api<T>(url: string): T {
  const args = ["-sfS", "-m", "30", url, "-H", "Accept-Version: v1"];
  if (process.env.UNSPLASH_ACCESS_KEY)
    args.push("-H", `Authorization: Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`);
  return JSON.parse(execFileSync("curl", args, { encoding: "utf8" })) as T;
}

const utm = "utm_source=mbe_stylishdress&utm_medium=referral";
const collection: Record<string, unknown[]> = {};
let requests = 0;

for (const [category, query] of Object.entries(QUERIES)) {
  const res = api<{ results: Photo[] }>(
    `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=15&orientation=portrait&content_filter=high`,
  );
  requests++;
  collection[category] = res.results
    .filter((p) => !p.premium && !p.plus)
    .map((p) => ({
      id: p.id,
      // Image servie par Unsplash, recadrée 4:5 (1200 × 1500) côté CDN
      url: `${p.urls.raw}&w=1200&h=1500&fit=crop&crop=faces,entropy&auto=format&q=80`,
      alt: p.alt_description,
      photographer: p.user.name,
      photographerUrl: `${p.user.links.html}?${utm}`,
      photoUrl: `${p.links.html}?${utm}`,
      downloadLocation: p.links.download_location,
    }));
  console.log(`${category} : ${collection[category]!.length} photos`);
}

const out = path.join(process.cwd(), "prisma", "data", "unsplash-collection.json");
fs.writeFileSync(
  out,
  JSON.stringify({ source: "Unsplash", license: "https://unsplash.com/license", collection }, null, 2),
);
console.log(`✅ ${out} (${requests} requêtes API)`);

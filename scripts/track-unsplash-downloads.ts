/**
 * Signale à Unsplash l'utilisation des photos retenues dans la collection
 * (règle de l'API : appeler download_location pour chaque photo utilisée).
 *   npx tsx scripts/track-unsplash-downloads.ts
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { COLLECTION } from "../prisma/data/collection";

const manifest = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "prisma", "data", "unsplash-collection.json"), "utf8"),
).collection;
const locations = new Set<string>();
for (const p of COLLECTION)
  for (const c of p.colors) {
    if (!c.photo) continue;
    const loc = manifest[c.photo.cat]?.[c.photo.index]?.downloadLocation;
    if (loc) locations.add(loc);
  }
let ok = 0;
for (const loc of locations) {
  const args = ["-sf", "-m", "20", "-o", "/dev/null", "-w", "%{http_code}", loc, "-H", "Accept-Version: v1"];
  if (process.env.UNSPLASH_ACCESS_KEY)
    args.push("-H", `Authorization: Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`);
  try {
    if (execFileSync("curl", args, { encoding: "utf8" }) === "200") ok++;
  } catch {
    /* on continue : la limite horaire peut être atteinte, relancer plus tard */
  }
}
console.log(`✅ ${ok}/${locations.size} utilisations signalées à Unsplash`);

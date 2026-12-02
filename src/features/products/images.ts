import "server-only";
import crypto from "node:crypto";
import sharp, { type Metadata } from "sharp";

import { getStorage } from "@/lib/storage";

/**
 * Traitement des images produits : toutes les photos (envoyées ou importées
 * d'un fournisseur) sont normalisées pour un rendu homogène sur le site :
 *   - orientation EXIF corrigée, métadonnées supprimées ;
 *   - recadrage 4:5 (1200 × 1500), centré ; les images plus petites ne sont pas agrandies
 *     au-delà de leur taille (fond sable ajouté si besoin) ;
 *   - conversion WebP qualité 82 (~120-250 Ko).
 */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "avif", "heif", "gif", "tiff"]);
const WIDTH = 1200;
const HEIGHT = 1500;

export class ImageError extends Error {}

export async function processAndStoreImage(input: Buffer): Promise<string> {
  if (input.byteLength > MAX_IMAGE_BYTES) throw new ImageError("Image trop volumineuse (10 Mo maximum).");

  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: 50_000_000 }).metadata();
  } catch {
    throw new ImageError("Fichier illisible : ce n'est pas une image valide.");
  }
  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
    throw new ImageError("Format non pris en charge (JPEG, PNG, WebP ou AVIF).");
  }
  if ((meta.width ?? 0) < 300 || (meta.height ?? 0) < 300) {
    throw new ImageError("Image trop petite (300 × 300 pixels minimum).");
  }

  const output = await sharp(input, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize(WIDTH, HEIGHT, { fit: "cover", position: "attention", withoutEnlargement: false })
    .flatten({ background: "#E8E0D2" }) // transparence PNG → fond sable
    .webp({ quality: 82 })
    .toBuffer();

  const key = `products/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.webp`;
  const storage = await getStorage();
  return storage.save(key, output, "image/webp");
}

export async function deleteStoredImage(url: string): Promise<void> {
  try {
    await (await getStorage()).remove(url);
  } catch (error) {
    console.error("[images] suppression impossible :", url, error);
  }
}

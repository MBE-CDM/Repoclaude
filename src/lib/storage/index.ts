import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Stockage des fichiers (images produits), interchangeable par variable d'env :
 *   STORAGE_DRIVER=local  → public/uploads (développement uniquement : le
 *                            système de fichiers de Vercel est en lecture seule)
 *   STORAGE_DRIVER=s3     → bucket S3 ou compatible (Cloudflare R2, Scaleway, OVH…)
 * Ajouter un driver (ex. Cloudinary) = implémenter `StorageDriver`.
 */
export interface StorageDriver {
  /** Enregistre le fichier et retourne son URL publique. */
  save(key: string, body: Buffer, contentType: string): Promise<string>;
  /** Supprime un fichier à partir de son URL publique (silencieux si absent). */
  remove(url: string): Promise<void>;
}

const localDriver: StorageDriver = {
  async save(key, body) {
    const full = path.join(process.cwd(), "public", "uploads", key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, body);
    return `/uploads/${key}`;
  },
  async remove(url) {
    if (!url.startsWith("/uploads/")) return; // jamais en dehors du dossier d'uploads
    const rel = path.normalize(url.slice("/uploads/".length));
    if (rel.startsWith("..")) return;
    await fs.rm(path.join(process.cwd(), "public", "uploads", rel), { force: true });
  },
};

async function s3Driver(): Promise<StorageDriver> {
  const { S3Client, PutObjectCommand, DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  const bucket = process.env.S3_BUCKET!;
  const publicUrl = (process.env.S3_PUBLIC_URL ?? "").replace(/\/$/, "");
  const client = new S3Client({
    region: process.env.S3_REGION ?? "auto",
    endpoint: process.env.S3_ENDPOINT || undefined, // R2 / Scaleway / MinIO
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
  });
  return {
    async save(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
      return `${publicUrl}/${key}`;
    },
    async remove(url) {
      if (!publicUrl || !url.startsWith(`${publicUrl}/`)) return;
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: url.slice(publicUrl.length + 1) }));
    },
  };
}

let driver: Promise<StorageDriver> | null = null;

export function getStorage(): Promise<StorageDriver> {
  driver ??= (async () => {
    const name = process.env.STORAGE_DRIVER ?? "local";
    if (name === "s3") return s3Driver();
    if (name !== "local") throw new Error(`STORAGE_DRIVER inconnu : ${name}`);
    return localDriver;
  })();
  return driver;
}

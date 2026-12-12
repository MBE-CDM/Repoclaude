import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { prisma } from '../db';
import { HttpError } from './erreurs';

const TYPES_OK = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
export type CategorieFichier = 'PRODUIT' | 'JUSTIFICATIF' | 'ARCHIVE';

/** Réception en mémoire (4 Mo max : limite de corps de requête des fonctions serverless). */
export function uploader(imagesSeulement = false) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 4 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ok = TYPES_OK.has(file.mimetype) && (!imagesSeulement || file.mimetype.startsWith('image/'));
      if (!ok) return cb(new HttpError(400, imagesSeulement ? 'Image JPEG, PNG ou WebP attendue' : 'PDF ou photo attendu'));
      cb(null, true);
    },
  });
}

/** Enregistre un fichier reçu en base et renvoie son nom unique. */
export async function enregistrerFichier(file: Express.Multer.File, categorie: CategorieFichier) {
  const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
  const nom = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  await prisma.fichier.create({ data: { nom, categorie, mime: file.mimetype, taille: file.size, contenu: new Uint8Array(file.buffer) } });
  return nom;
}

export async function ecrireFichier(nom: string, categorie: CategorieFichier, mime: string, contenu: string | Buffer) {
  const octets = typeof contenu === 'string' ? Buffer.from(contenu, 'utf8') : contenu;
  await prisma.fichier.create({ data: { nom, categorie, mime, taille: octets.length, contenu: new Uint8Array(octets) } });
}

export async function lireFichier(nom: string, categorie?: CategorieFichier) {
  const f = await prisma.fichier.findUnique({ where: { nom: path.basename(nom) } });
  if (!f || (categorie && f.categorie !== categorie)) return null;
  return f;
}

export async function supprimerFichier(nom: string | null | undefined) {
  if (!nom) return;
  await prisma.fichier.deleteMany({ where: { nom: path.basename(nom), categorie: { not: 'ARCHIVE' } } });
}

/** Sert un fichier stocké en base (cache long : les noms sont uniques et immuables). */
export function servirFichier(categorie: CategorieFichier, options: { telechargement?: boolean } = {}) {
  return async (req: Request, res: Response) => {
    const f = await lireFichier(String(req.params.nom), categorie);
    if (!f) return res.status(404).json({ erreur: 'Fichier introuvable' });
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Cache-Control', categorie === 'PRODUIT' ? 'public, max-age=31536000, immutable' : 'private, no-store');
    if (options.telechargement) res.setHeader('Content-Disposition', `attachment; filename="${f.nom}"`);
    res.end(Buffer.from(f.contenu));
  };
}

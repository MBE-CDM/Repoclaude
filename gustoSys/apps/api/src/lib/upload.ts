import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { config } from '../config';
import { HttpError } from './erreurs';

const TYPES_OK = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export function uploader(sousDossier: 'produits' | 'justificatifs', imagesSeulement = false) {
  const dossier = path.join(config.dossierUploads, sousDossier);
  fs.mkdirSync(dossier, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: dossier,
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
        cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
      },
    }),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ok = TYPES_OK.has(file.mimetype) && (!imagesSeulement || file.mimetype.startsWith('image/'));
      if (!ok) return cb(new HttpError(400, imagesSeulement ? 'Image JPEG, PNG ou WebP attendue' : 'PDF ou photo attendu'));
      cb(null, true);
    },
  });
}

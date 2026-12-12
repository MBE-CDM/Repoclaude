import { z } from 'zod';

export const id = z.coerce.number().int().positive();
export const cents = z.number().int();
export const centsPositif = z.number().int().min(0);
export const tauxBp = z.number().int().min(0).max(10000);
export const milli = z.number().int();
export const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date AAAA-MM-JJ');
export const couleur = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur #RRGGBB');
export const texte = (max = 200) => z.string().trim().min(1, 'Champ obligatoire').max(max);

import { z } from "zod";

/**
 * Montant saisi en MAD (« 199 », « 199,90 », « 1 299.5 ») → centimes (entier).
 * Accepte la virgule française et les espaces de milliers.
 */
export const moneyCents = (label = "Le montant") =>
  z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "number" ? v : Number(v.replace(/\s/g, "").replace(",", "."))))
    .refine((v) => Number.isFinite(v), { error: `${label} doit être un nombre.` })
    .refine((v) => v >= 0, { error: `${label} ne peut pas être négatif.` })
    .refine((v) => v <= 1_000_000, { error: `${label} est trop élevé.` })
    .transform((v) => Math.round(v * 100));

/** Variante optionnelle : chaîne vide → null. */
export const optionalMoneyCents = (label = "Le montant") =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => (v === "" || v === null || v === undefined ? null : v))
    .pipe(z.union([z.null(), moneyCents(label)]));

/** Centimes → valeur pour un champ de saisie (« 199.9 »). */
export const centsToInput = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? "" : String(cents / 100);

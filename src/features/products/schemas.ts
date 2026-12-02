import { z } from "zod";

import { moneyCents, optionalMoneyCents } from "@/lib/validation/money";

/** Tailles dans l'ordre d'affichage. */
export const SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const variantSchema = z.object({
  id: z.string().optional(),
  size: z.enum(SIZES, { error: "Taille invalide." }),
  color: z.string().trim().min(1, { error: "Couleur obligatoire." }).max(40),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, { error: "Code couleur invalide (ex. #1E3A5F)." })
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, { error: "SKU obligatoire." })
    .max(60)
    .regex(/^[A-Z0-9-_.]+$/, { error: "SKU : lettres, chiffres, - _ . uniquement." }),
  stock: z.coerce
    .number({ error: "Stock invalide." })
    .int({ error: "Le stock doit être un nombre entier." })
    .min(0, { error: "Le stock ne peut pas être négatif." })
    .max(100_000),
});

export const imageSchema = z.object({
  url: z
    .string()
    .min(1)
    .max(500)
    .refine((u) => u.startsWith("/uploads/") || u.startsWith("/images/") || u.startsWith("https://"), {
      error: "URL d'image invalide.",
    }),
  alt: z.string().trim().max(160).nullable().optional(),
});

export const productSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(2, { error: "Le nom est obligatoire (2 caractères min.)." }).max(120),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .max(140)
      .refine((s) => s === "" || slugRegex.test(s), {
        error: "Slug : minuscules, chiffres et tirets uniquement.",
      }),
    description: z
      .string()
      .trim()
      .min(10, { error: "La description doit contenir au moins 10 caractères." })
      .max(5000),
    price: moneyCents("Le prix").refine((v) => v > 0, { error: "Le prix doit être supérieur à 0." }),
    salePrice: optionalMoneyCents("Le prix promo"),
    categoryId: z.string().min(1, { error: "Choisissez une catégorie." }),
    active: z.boolean(),
    featured: z.boolean(),
    images: z.array(imageSchema).max(12, { error: "12 images maximum." }),
    variants: z
      .array(variantSchema)
      .min(1, { error: "Ajoutez au moins une variante (taille / couleur)." })
      .max(120),
  })
  .superRefine((p, ctx) => {
    if (p.salePrice !== null && p.salePrice >= p.price) {
      ctx.addIssue({
        code: "custom",
        path: ["salePrice"],
        message: "Le prix promo doit être inférieur au prix.",
      });
    }
    const combos = new Set<string>();
    const skus = new Set<string>();
    p.variants.forEach((v, i) => {
      const combo = `${v.size}|${v.color.toLowerCase()}`;
      if (combos.has(combo)) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", i, "size"],
          message: `Doublon : ${v.color} / ${v.size}.`,
        });
      }
      combos.add(combo);
      if (skus.has(v.sku))
        ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: `SKU en double : ${v.sku}.` });
      skus.add(v.sku);
    });
  });

export type ProductInput = z.input<typeof productSchema>;
export type VariantInput = z.input<typeof variantSchema>;

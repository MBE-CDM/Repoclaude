import { z } from "zod";

import { emailSchema } from "@/features/auth/schemas";
import { SHIPPING_COUNTRIES } from "@/features/checkout/countries";

const text = (label: string, max = 100) =>
  z
    .string({ error: `${label} est obligatoire.` })
    .trim()
    .min(1, { error: `${label} est obligatoire.` })
    .max(max, { error: `${label} est trop long.` });

export const checkoutSchema = z.object({
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s.-]/g, ""))
    .refine((v) => /^\+?[0-9]{8,15}$/.test(v), { error: "Numéro de téléphone invalide (utile au livreur)." }),
  fullName: text("Le nom complet", 80),
  line1: text("L'adresse", 120),
  line2: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null),
  city: text("La ville", 60),
  postalCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 -]{3,10}$/, { error: "Code postal invalide." }),
  country: z.enum(SHIPPING_COUNTRIES, { error: "Pays de livraison non pris en charge." }),
  saveAddress: z.boolean().default(false),
  paymentMethod: z.enum(["CARTE", "LIVRAISON"], { error: "Choisissez un mode de paiement." }),
  giftPackaging: z.boolean().default(false),
  acceptTerms: z.literal(true, { error: "Veuillez accepter les conditions générales de vente." }),
});
export type CheckoutInput = z.input<typeof checkoutSchema>;

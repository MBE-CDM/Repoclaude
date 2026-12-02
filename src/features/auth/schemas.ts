import { z } from "zod";

/**
 * Schémas de validation (Zod) partagés client/serveur.
 * Toute donnée entrante est re-validée côté serveur, même si le formulaire
 * l'a déjà validée côté client.
 */

export const emailSchema = z
  .string({ error: "L'email est obligatoire." })
  .trim()
  .toLowerCase()
  .min(1, { error: "L'email est obligatoire." })
  .max(254, { error: "Email trop long." })
  .pipe(z.email({ error: "Adresse email invalide." }));

/** Règles : 8 caractères min., au moins une lettre et un chiffre. */
export const newPasswordSchema = z
  .string({ error: "Le mot de passe est obligatoire." })
  .min(8, { error: "Le mot de passe doit contenir au moins 8 caractères." })
  .max(72, { error: "Le mot de passe ne doit pas dépasser 72 caractères." }) // limite bcrypt
  .regex(/[A-Za-z]/, { error: "Le mot de passe doit contenir au moins une lettre." })
  .regex(/[0-9]/, { error: "Le mot de passe doit contenir au moins un chiffre." });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: "Le mot de passe est obligatoire." }).max(72),
});
export type LoginInput = z.infer<typeof loginSchema>;

const nameSchema = (label: string) =>
  z
    .string()
    .trim()
    .min(1, { error: `${label} est obligatoire.` })
    .max(60, { error: `${label} est trop long.` });

/** Téléphone optionnel, format international souple : +212 6 12 34 56 78, 0612345678… */
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.-]/g, ""))
  .refine((v) => v === "" || /^\+?[0-9]{8,15}$/.test(v), { error: "Numéro de téléphone invalide." })
  .transform((v) => (v === "" ? undefined : v))
  .optional();

export const registerSchema = z
  .object({
    firstName: nameSchema("Le prénom"),
    lastName: nameSchema("Le nom"),
    email: emailSchema,
    phone: phoneSchema,
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    error: "Les mots de passe ne correspondent pas.",
    path: ["confirmPassword"],
  });
export type RegisterInput = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(32, { error: "Lien invalide." }).max(128),
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    error: "Les mots de passe ne correspondent pas.",
    path: ["confirmPassword"],
  });

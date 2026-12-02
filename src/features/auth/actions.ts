"use server";

/**
 * Server Actions d'authentification.
 * CSRF : Next.js n'exécute une Server Action que si l'en-tête Origin correspond
 * à l'hôte ; les appels cross-site sont donc rejetés nativement.
 */
import { headers } from "next/headers";
import { AuthError, CredentialsSignin } from "next-auth";
import { Prisma } from "@prisma/client";
import { type z } from "zod";

import { signIn, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { isRateLimited, recordAttempt } from "@/lib/auth/rate-limit";
import { getClientIp, safeCallbackUrl } from "@/lib/security/request";
import { authErrorMessage } from "@/features/auth/messages";
import { requestPasswordReset, resetPassword } from "@/features/auth/password-reset";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/features/auth/schemas";

/** État renvoyé aux formulaires (useFormState). */
export type FormState = {
  ok?: boolean;
  message?: string; // message global (erreur ou succès)
  fieldErrors?: Record<string, string[] | undefined>;
};

function fieldErrorsOf(error: z.ZodError): FormState {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, message: "Veuillez corriger les champs indiqués.", fieldErrors };
}

/** Relance les erreurs internes de Next (redirect) ; traduit les erreurs Auth.js. */
function handleSignInError(error: unknown): FormState {
  if (error instanceof CredentialsSignin) return { ok: false, message: authErrorMessage(error.code)! };
  if (error instanceof AuthError) return { ok: false, message: authErrorMessage("default")! };
  throw error; // NEXT_REDIRECT en cas de succès
}

// -----------------------------------------------------------------------------
// Connexion (client et back-office)
// -----------------------------------------------------------------------------

async function login(formData: FormData, scope: "client" | "admin"): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return fieldErrorsOf(parsed.error);

  const fallback = scope === "admin" ? "/admin" : "/compte";
  const redirectTo = safeCallbackUrl(formData.get("callbackUrl"), fallback);
  try {
    await signIn("credentials", { ...parsed.data, scope, redirectTo });
    return { ok: true };
  } catch (error) {
    return handleSignInError(error);
  }
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return login(formData, "client");
}

export async function adminLoginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return login(formData, "admin");
}

// -----------------------------------------------------------------------------
// Inscription client
// -----------------------------------------------------------------------------

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrorsOf(parsed.error);

  // Limite les créations de comptes en rafale : 10 inscriptions / heure / IP.
  const rule = [{ key: `register:ip:${getClientIp(headers())}`, max: 10, windowMs: 3600_000 }];
  if (await isRateLimited(rule)) {
    return { ok: false, message: "Trop d'inscriptions depuis cette connexion. Réessayez plus tard." };
  }

  const { firstName, lastName, email, phone, password } = parsed.data;
  try {
    await prisma.user.create({
      data: { firstName, lastName, email, phone, password: await hashPassword(password), role: "CLIENT" },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        ok: false,
        message: "Un compte existe déjà avec cet email.",
        fieldErrors: {
          email: [
            "Un compte existe déjà avec cet email. Connectez-vous ou réinitialisez votre mot de passe.",
          ],
        },
      };
    }
    throw error;
  }
  // Compté comme « échec » pour alimenter la limite ci-dessus.
  await recordAttempt(rule, false);

  // Connexion automatique après inscription
  try {
    await signIn("credentials", {
      email,
      password,
      scope: "client",
      redirectTo: safeCallbackUrl(formData.get("callbackUrl"), "/compte"),
    });
    return { ok: true };
  } catch (error) {
    return handleSignInError(error);
  }
}

// -----------------------------------------------------------------------------
// Mot de passe oublié / réinitialisation
// -----------------------------------------------------------------------------

const FORGOT_OK_MESSAGE =
  "Si un compte existe avec cet email, vous allez recevoir un lien pour réinitialiser votre mot de passe.";

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return fieldErrorsOf(parsed.error);

  // 5 demandes / 15 min par IP et 3 par email
  const rules = [
    { key: `reset:ip:${getClientIp(headers())}`, max: 5, windowMs: 15 * 60_000 },
    { key: `reset:email:${parsed.data.email}`, max: 3, windowMs: 15 * 60_000 },
  ];
  if (await isRateLimited(rules)) {
    return { ok: false, message: "Trop de demandes. Veuillez réessayer dans 15 minutes." };
  }
  await recordAttempt(rules, false);
  await requestPasswordReset(parsed.data.email);

  // Même réponse que le compte existe ou non (pas d'énumération des emails).
  return { ok: true, message: FORGOT_OK_MESSAGE };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrorsOf(parsed.error);

  const done = await resetPassword(parsed.data.token, parsed.data.password);
  if (!done) {
    return { ok: false, message: "Ce lien est invalide ou a expiré. Faites une nouvelle demande." };
  }
  return { ok: true, message: "Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter." };
}

// -----------------------------------------------------------------------------
// Déconnexion
// -----------------------------------------------------------------------------

export async function logoutAction(formData: FormData): Promise<void> {
  const to = formData.get("redirectTo") === "/admin/login" ? "/admin/login" : "/";
  await signOut({ redirectTo: to });
}

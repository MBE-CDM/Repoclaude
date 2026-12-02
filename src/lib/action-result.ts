import { type z } from "zod";

/**
 * Résultat standard des Server Actions du back-office.
 * Les formulaires l'utilisent pour afficher erreurs de champ et notifications.
 */
export type ActionResult<T = undefined> = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  data?: T;
};

export function fromZodError(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, message: "Veuillez corriger les champs indiqués.", fieldErrors };
}

export const ok = <T>(message?: string, data?: T): ActionResult<T> => ({ ok: true, message, data });
export const fail = (message: string): ActionResult<never> => ({ ok: false, message });

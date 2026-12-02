"use client";

import { useFormState } from "react-dom";

import { FormField } from "@/components/forms/form-field";
import { PasswordField } from "@/components/forms/password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui/alert";
import { registerAction, type FormState } from "@/features/auth/actions";

export function RegisterForm({ callbackUrl }: { callbackUrl?: string }) {
  const [state, formAction] = useFormState<FormState, FormData>(registerAction, {});
  const e = state.fieldErrors;

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.message && !state.ok && <Alert variant="error">{state.message}</Alert>}
      {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Prénom" name="firstName" autoComplete="given-name" required errors={e?.firstName} />
        <FormField label="Nom" name="lastName" autoComplete="family-name" required errors={e?.lastName} />
      </div>
      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        errors={e?.email}
      />
      <FormField
        label="Téléphone (facultatif)"
        name="phone"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        placeholder="+212 6 12 34 56 78"
        errors={e?.phone}
      />
      <PasswordField
        label="Mot de passe"
        name="password"
        autoComplete="new-password"
        required
        hint="8 caractères minimum, avec au moins une lettre et un chiffre."
        errors={e?.password}
      />
      <PasswordField
        label="Confirmer le mot de passe"
        name="confirmPassword"
        autoComplete="new-password"
        required
        errors={e?.confirmPassword}
      />

      <SubmitButton className="w-full" size="lg">
        Créer mon compte
      </SubmitButton>
    </form>
  );
}

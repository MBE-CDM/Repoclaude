"use client";

import Link from "next/link";
import { useFormState } from "react-dom";

import { PasswordField } from "@/components/forms/password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { resetPasswordAction, type FormState } from "@/features/auth/actions";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction] = useFormState<FormState, FormData>(resetPasswordAction, {});

  if (state.ok) {
    return (
      <div className="space-y-4">
        <Alert variant="success">{state.message}</Alert>
        <Button asChild className="w-full" size="lg">
          <Link href="/connexion">Se connecter</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.message && <Alert variant="error">{state.message}</Alert>}
      <input type="hidden" name="token" value={token} />
      <PasswordField
        label="Nouveau mot de passe"
        name="password"
        autoComplete="new-password"
        required
        autoFocus
        hint="8 caractères minimum, avec au moins une lettre et un chiffre."
        errors={state.fieldErrors?.password}
      />
      <PasswordField
        label="Confirmer le mot de passe"
        name="confirmPassword"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton className="w-full" size="lg">
        Enregistrer le mot de passe
      </SubmitButton>
    </form>
  );
}

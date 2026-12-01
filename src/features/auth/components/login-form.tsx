"use client";

import Link from "next/link";
import { useFormState } from "react-dom";

import { FormField } from "@/components/forms/form-field";
import { PasswordField } from "@/components/forms/password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui/alert";
import { adminLoginAction, loginAction, type FormState } from "@/features/auth/actions";

type Props = {
  scope?: "client" | "admin";
  callbackUrl?: string;
  /** Message initial (ex. erreur passée en paramètre d'URL par le middleware). */
  initialMessage?: string | null;
};

export function LoginForm({ scope = "client", callbackUrl, initialMessage }: Props) {
  const action = scope === "admin" ? adminLoginAction : loginAction;
  const [state, formAction] = useFormState<FormState, FormData>(action, {
    ok: false,
    message: initialMessage ?? undefined,
  });

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.message && !state.ok && <Alert variant="error">{state.message}</Alert>}
      {callbackUrl && <input type="hidden" name="callbackUrl" value={callbackUrl} />}

      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        autoFocus
        errors={state.fieldErrors?.email}
      />
      <div className="space-y-2">
        <PasswordField
          label="Mot de passe"
          name="password"
          autoComplete="current-password"
          required
          errors={state.fieldErrors?.password}
        />
        {scope === "client" && (
          <div className="text-right">
            <Link
              href="/mot-de-passe-oublie"
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              Mot de passe oublié ?
            </Link>
          </div>
        )}
      </div>

      <SubmitButton className="w-full" size="lg">
        Se connecter
      </SubmitButton>
    </form>
  );
}

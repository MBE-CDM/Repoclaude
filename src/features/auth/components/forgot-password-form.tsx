"use client";

import { useFormState } from "react-dom";

import { FormField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui/alert";
import { forgotPasswordAction, type FormState } from "@/features/auth/actions";

export function ForgotPasswordForm() {
  const [state, formAction] = useFormState<FormState, FormData>(forgotPasswordAction, {});

  if (state.ok) return <Alert variant="success">{state.message}</Alert>;

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.message && <Alert variant="error">{state.message}</Alert>}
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
      <SubmitButton className="w-full" size="lg">
        Recevoir le lien
      </SubmitButton>
    </form>
  );
}

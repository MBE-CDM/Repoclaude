"use client";

import { useFormState } from "react-dom";

import { FormField } from "@/components/forms/form-field";
import { PasswordField } from "@/components/forms/password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { changePasswordAction, updateProfileAction } from "@/features/account/actions";
import { useActionToast } from "@/hooks/use-action-toast";
import { type ActionResult } from "@/lib/action-result";

export function ProfileForm({
  initial,
}: {
  initial: { firstName: string; lastName: string; phone: string; email: string };
}) {
  const [state, action] = useFormState<ActionResult, FormData>(updateProfileAction, { ok: true });
  useActionToast(state);
  const e = state.fieldErrors;
  return (
    <form action={action} className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <FormField
          label="Prénom"
          name="firstName"
          autoComplete="given-name"
          defaultValue={initial.firstName}
          errors={e?.firstName}
        />
        <FormField
          label="Nom"
          name="lastName"
          autoComplete="family-name"
          defaultValue={initial.lastName}
          errors={e?.lastName}
        />
      </div>
      <FormField
        label="Email"
        name="email-readonly"
        defaultValue={initial.email}
        disabled
        hint="Pour changer d'email, contactez le service client."
      />
      <FormField
        label="Téléphone"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={initial.phone}
        errors={e?.phone}
      />
      <SubmitButton>Enregistrer</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useFormState<ActionResult, FormData>(changePasswordAction, { ok: true });
  useActionToast(state);
  const e = state.fieldErrors;
  return (
    <form
      action={action}
      className="space-y-6"
      key={state.ok && state.message ? state.message + Date.now() : "pw"}
    >
      <PasswordField
        label="Mot de passe actuel"
        name="current"
        autoComplete="current-password"
        errors={e?.current}
      />
      <PasswordField
        label="Nouveau mot de passe"
        name="password"
        autoComplete="new-password"
        hint="8 caractères minimum, une lettre et un chiffre."
        errors={e?.password}
      />
      <PasswordField label="Confirmer" name="confirm" autoComplete="new-password" errors={e?.confirm} />
      <SubmitButton variant="outline">Changer le mot de passe</SubmitButton>
    </form>
  );
}

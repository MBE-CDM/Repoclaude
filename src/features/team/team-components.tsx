"use client";

import * as React from "react";
import { useFormState } from "react-dom";
import { useTransition } from "react";

import { FormField } from "@/components/forms/form-field";
import { PasswordField } from "@/components/forms/password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { createStaffAction, updateStaffAction } from "@/features/team/actions";
import { useActionToast } from "@/hooks/use-action-toast";
import { type ActionResult } from "@/lib/action-result";
import { notify } from "@/lib/notify";

function CreateStaffForm({ onDone }: { onDone: () => void }) {
  const [state, action] = useFormState<ActionResult, FormData>(createStaffAction, { ok: false });
  useActionToast(state);
  React.useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  const e = state.fieldErrors;
  return (
    <form action={action} className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <FormField label="Prénom" name="firstName" errors={e?.firstName} required autoFocus />
        <FormField label="Nom" name="lastName" errors={e?.lastName} required />
      </div>
      <FormField label="Email" name="email" type="email" errors={e?.email} required />
      <div className="space-y-2">
        <Label htmlFor="role">Rôle</Label>
        <NativeSelect id="role" name="role" defaultValue="MANAGER">
          <option value="MANAGER">Manager — produits, commandes, promotions</option>
          <option value="ADMIN">Administrateur — accès complet</option>
        </NativeSelect>
      </div>
      <PasswordField
        label="Mot de passe provisoire"
        name="password"
        autoComplete="new-password"
        hint="8 caractères min., une lettre et un chiffre. À changer via « Mot de passe oublié »."
        errors={e?.password}
      />
      <SubmitButton className="w-full">Créer le compte</SubmitButton>
    </form>
  );
}

export function CreateStaffDialog({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const close = React.useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouveau membre</DialogTitle>
          <DialogDescription>Accès au back-office selon le rôle choisi.</DialogDescription>
        </DialogHeader>
        {open && <CreateStaffForm onDone={close} />}
      </DialogContent>
    </Dialog>
  );
}

export function StaffRoleSelect({
  id,
  role,
  disabled,
}: {
  id: string;
  role: "ADMIN" | "MANAGER";
  disabled?: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <select
      value={role}
      disabled={disabled || pending}
      aria-label="Rôle"
      onChange={(e) =>
        start(async () =>
          notify(await updateStaffAction(id, { role: e.target.value as "ADMIN" | "MANAGER" })),
        )
      }
      className="h-9 border-0 border-b border-foreground/20 bg-transparent text-sm font-light disabled:opacity-60"
    >
      <option value="MANAGER">Manager</option>
      <option value="ADMIN">Administrateur</option>
    </select>
  );
}

export function StaffActiveButton({ id, active, name }: { id: string; active: boolean; name: string }) {
  return (
    <ConfirmDialog
      title={active ? "Désactiver ce compte ?" : "Réactiver ce compte ?"}
      description={
        active ? `${name} perdra l'accès au back-office.` : `${name} retrouvera l'accès au back-office.`
      }
      confirmLabel={active ? "Désactiver" : "Réactiver"}
      destructive={active}
      onConfirm={async () => notify(await updateStaffAction(id, { active: !active }))}
      trigger={
        <Button variant="ghost" size="sm">
          {active ? "Désactiver" : "Réactiver"}
        </Button>
      }
    />
  );
}

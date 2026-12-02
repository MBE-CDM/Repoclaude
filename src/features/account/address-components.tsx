"use client";

import * as React from "react";
import { useFormState } from "react-dom";

import { FormField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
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
import { deleteAddressAction, saveAddressAction } from "@/features/account/actions";
import { COUNTRY_OPTIONS } from "@/features/checkout/countries";
import { useActionToast } from "@/hooks/use-action-toast";
import { type ActionResult } from "@/lib/action-result";
import { notify } from "@/lib/notify";

export type AddressValues = {
  id?: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
};

function AddressForm({ initial, onDone }: { initial: AddressValues; onDone: () => void }) {
  const [state, action] = useFormState<ActionResult, FormData>(saveAddressAction, { ok: false });
  useActionToast(state);
  React.useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  const e = state.fieldErrors;
  return (
    <form action={action} className="space-y-5">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormField
        label="Nom de l'adresse (facultatif)"
        name="label"
        placeholder="Maison, Bureau…"
        defaultValue={initial.label}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Nom complet"
          name="fullName"
          autoComplete="name"
          defaultValue={initial.fullName}
          errors={e?.fullName}
        />
        <FormField label="Téléphone" name="phone" type="tel" defaultValue={initial.phone} errors={e?.phone} />
      </div>
      <FormField
        label="Adresse"
        name="line1"
        autoComplete="address-line1"
        defaultValue={initial.line1}
        errors={e?.line1}
      />
      <FormField label="Complément" name="line2" autoComplete="address-line2" defaultValue={initial.line2} />
      <div className="grid gap-5 sm:grid-cols-3">
        <FormField
          label="Code postal"
          name="postalCode"
          defaultValue={initial.postalCode}
          errors={e?.postalCode}
        />
        <FormField
          label="Ville"
          name="city"
          defaultValue={initial.city}
          errors={e?.city}
          className="sm:col-span-2"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="country">Pays</Label>
        <NativeSelect id="country" name="country" defaultValue={initial.country}>
          {COUNTRY_OPTIONS.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <CheckboxField name="isDefault" label="Adresse par défaut" defaultChecked={initial.isDefault} />
      <SubmitButton className="w-full">Enregistrer</SubmitButton>
    </form>
  );
}

export function AddressDialog({ trigger, initial }: { trigger: React.ReactNode; initial: AddressValues }) {
  const [open, setOpen] = React.useState(false);
  const close = React.useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial.id ? "Modifier l'adresse" : "Nouvelle adresse"}</DialogTitle>
          <DialogDescription>
            Elle sera proposée automatiquement lors de vos prochaines commandes.
          </DialogDescription>
        </DialogHeader>
        {open && <AddressForm initial={initial} onDone={close} />}
      </DialogContent>
    </Dialog>
  );
}

export function DeleteAddressButton({ id }: { id: string }) {
  return (
    <ConfirmDialog
      title="Supprimer cette adresse ?"
      confirmLabel="Supprimer"
      destructive
      onConfirm={async () => notify(await deleteAddressAction(id))}
      trigger={
        <Button variant="link" size="sm" className="eyebrow text-muted-foreground">
          Supprimer
        </Button>
      }
    />
  );
}

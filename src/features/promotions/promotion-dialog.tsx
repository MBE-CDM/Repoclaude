"use client";

import * as React from "react";
import { useFormState } from "react-dom";

import { FormField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { CheckboxField } from "@/components/ui/checkbox-field";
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
import { savePromotionAction } from "@/features/promotions/actions";
import { useActionToast } from "@/hooks/use-action-toast";
import { type ActionResult } from "@/lib/action-result";

export type PromotionValues = {
  id?: string;
  code: string;
  type: "POURCENTAGE" | "MONTANT_FIXE";
  value: string;
  startsAt: string;
  endsAt: string;
  minAmount: string;
  maxUses: string;
  active: boolean;
};

function PromotionForm({ initial, onDone }: { initial: PromotionValues; onDone: () => void }) {
  const [state, action] = useFormState<ActionResult, FormData>(savePromotionAction, { ok: false });
  const [type, setType] = React.useState(initial.type);
  useActionToast(state);
  React.useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  const e = state.fieldErrors;

  return (
    <form action={action} className="space-y-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormField
        label="Code"
        name="code"
        defaultValue={initial.code}
        errors={e?.code}
        className="[&_input]:font-mono [&_input]:uppercase"
        autoFocus
        required
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="type">Type de remise</Label>
          <NativeSelect
            id="type"
            name="type"
            value={type}
            onChange={(ev) => setType(ev.target.value as PromotionValues["type"])}
          >
            <option value="POURCENTAGE">Pourcentage</option>
            <option value="MONTANT_FIXE">Montant fixe (MAD)</option>
          </NativeSelect>
        </div>
        <FormField
          label={type === "POURCENTAGE" ? "Remise (%)" : "Remise (MAD)"}
          name="value"
          inputMode="decimal"
          defaultValue={initial.value}
          errors={e?.value}
          required
        />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <FormField
          label="Début"
          name="startsAt"
          type="date"
          defaultValue={initial.startsAt}
          errors={e?.startsAt}
          required
        />
        <FormField
          label="Fin (incluse)"
          name="endsAt"
          type="date"
          defaultValue={initial.endsAt}
          errors={e?.endsAt}
          required
        />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <FormField
          label="Panier minimum (MAD)"
          name="minAmount"
          inputMode="decimal"
          defaultValue={initial.minAmount}
          hint="Vide = sans minimum"
          errors={e?.minAmount}
        />
        <FormField
          label="Utilisations max."
          name="maxUses"
          inputMode="numeric"
          defaultValue={initial.maxUses}
          hint="Vide = illimité"
          errors={e?.maxUses}
        />
      </div>
      <CheckboxField name="active" label="Code actif" defaultChecked={initial.active} />
      <SubmitButton className="w-full">{initial.id ? "Enregistrer" : "Créer le code"}</SubmitButton>
    </form>
  );
}

export function PromotionDialog({
  trigger,
  initial,
}: {
  trigger: React.ReactNode;
  initial: PromotionValues;
}) {
  const [open, setOpen] = React.useState(false);
  const close = React.useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial.id ? "Modifier le code" : "Nouveau code promo"}</DialogTitle>
          <DialogDescription>
            Le client saisit ce code dans son panier. La remise est recalculée côté serveur.
          </DialogDescription>
        </DialogHeader>
        {open && <PromotionForm initial={initial} onDone={close} />}
      </DialogContent>
    </Dialog>
  );
}

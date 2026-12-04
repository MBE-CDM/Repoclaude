"use client";

import { useFormState } from "react-dom";

import { FormField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Panel } from "@/components/admin/page-header";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useActionToast } from "@/hooks/use-action-toast";
import { type ActionResult } from "@/lib/action-result";
import { updateSettingsAction } from "@/features/settings/actions";

type Props = {
  initial: {
    maintenanceMode: boolean;
    maintenanceMessage: string;
    shippingFee: string;
    freeShippingThreshold: string;
    freeShippingMinItems: string;
    cashOnDelivery: boolean;
  };
};

export function SettingsForm({ initial }: Props) {
  const [state, action] = useFormState<ActionResult, FormData>(updateSettingsAction, { ok: true });
  useActionToast(state);
  const e = state.fieldErrors;

  return (
    <form action={action} className="grid max-w-3xl gap-6">
      <Panel title="Maintenance">
        <div className="space-y-5">
          <CheckboxField
            name="maintenanceMode"
            label="Activer le mode maintenance"
            hint="Les visiteurs voient une page « Site en maintenance ». Les membres de l'équipe connectés continuent de voir la boutique."
            defaultChecked={initial.maintenanceMode}
          />
          <div className="space-y-2">
            <Label htmlFor="maintenanceMessage">Message affiché</Label>
            <Textarea
              id="maintenanceMessage"
              name="maintenanceMessage"
              defaultValue={initial.maintenanceMessage}
              aria-invalid={!!e?.maintenanceMessage || undefined}
              rows={3}
            />
            {e?.maintenanceMessage && <p className="text-sm text-destructive">{e.maintenanceMessage[0]}</p>}
          </div>
        </div>
      </Panel>

      <Panel title="Livraison">
        <div className="grid gap-6 sm:grid-cols-2">
          <FormField
            label="Frais de livraison (MAD TTC)"
            name="shippingFee"
            inputMode="decimal"
            defaultValue={initial.shippingFee}
            errors={e?.shippingFee}
          />
          <FormField
            label="Livraison gratuite dès (MAD TTC)"
            name="freeShippingThreshold"
            inputMode="decimal"
            defaultValue={initial.freeShippingThreshold}
            hint="0 = règle désactivée."
            errors={e?.freeShippingThreshold}
          />
          <FormField
            label="Livraison gratuite dès (nombre d'articles)"
            name="freeShippingMinItems"
            inputMode="numeric"
            defaultValue={initial.freeShippingMinItems}
            hint="Affiché dans la barre d'annonce. 0 = règle désactivée."
            errors={e?.freeShippingMinItems}
          />
        </div>
      </Panel>

      <Panel title="Paiement">
        <CheckboxField
          name="cashOnDelivery"
          label="Proposer le paiement à la livraison"
          hint="Le client paie en espèces au livreur. La commande est confirmée et le stock réservé immédiatement."
          defaultChecked={initial.cashOnDelivery}
        />
      </Panel>

      <div>
        <SubmitButton>Enregistrer</SubmitButton>
      </div>
    </form>
  );
}

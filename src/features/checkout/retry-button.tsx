"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { retryPaymentAction } from "@/features/checkout/actions";
import { redirectToGateway } from "@/features/checkout/redirect-to-gateway";
import { CardForm, useCardForm } from "@/features/payment/card-form";

export function RetryPaymentButton({
  number,
  token,
  label,
  cardForm = false,
}: {
  number: string;
  token: string;
  label: string;
  /** Saisie de la carte sur la page (modèle CMI 3D_PAY). */
  cardForm?: boolean;
}) {
  const [pending, setPending] = React.useState(false);
  const cardState = useCardForm();
  return (
    <div className="w-full max-w-md space-y-6 text-left">
      {cardForm && <CardForm state={cardState} />}
      <Button
        size="lg"
        className="w-full"
        loading={pending}
        onClick={async () => {
          const cardFields = cardForm ? cardState.validate() : {};
          if (!cardFields) return;
          setPending(true);
          const r = await retryPaymentAction(number, token);
          if (r.ok && r.data) return redirectToGateway(r.data, r.data.collectsCard ? cardFields : {});
          toast.error(r.message ?? "Impossible de relancer le paiement.");
          setPending(false);
        }}
      >
        {label}
      </Button>
    </div>
  );
}

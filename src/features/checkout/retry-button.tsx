"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { retryPaymentAction } from "@/features/checkout/actions";
import { redirectToGateway } from "@/features/checkout/redirect-to-gateway";

export function RetryPaymentButton({
  number,
  token,
  label,
}: {
  number: string;
  token: string;
  label: string;
}) {
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      size="lg"
      loading={pending}
      onClick={async () => {
        setPending(true);
        const r = await retryPaymentAction(number, token);
        if (r.ok && r.data) return redirectToGateway(r.data);
        toast.error(r.message ?? "Impossible de relancer le paiement.");
        setPending(false);
      }}
    >
      {label}
    </Button>
  );
}

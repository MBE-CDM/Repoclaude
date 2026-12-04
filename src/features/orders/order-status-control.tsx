"use client";

import * as React from "react";
import type { OrderStatus, PaymentMethod } from "@prisma/client";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveOrderNoteAction, updateOrderStatusAction } from "@/features/orders/actions";
import { ORDER_STATUS_LABEL, transitionsFor } from "@/features/orders/status";
import { notify } from "@/lib/notify";

const DESTRUCTIVE: OrderStatus[] = ["ANNULEE", "REMBOURSEE"];

/** Boutons de changement de statut + note interne (ex. numéro de suivi). */
export function OrderStatusControl({
  orderId,
  status,
  note,
  method,
}: {
  orderId: string;
  status: OrderStatus;
  note: string;
  method: PaymentMethod;
}) {
  const [value, setValue] = React.useState(note);
  const [saving, start] = React.useTransition();
  const next = transitionsFor(status, method);

  return (
    <div className="space-y-6">
      {next.length ? (
        <div className="flex flex-wrap gap-2">
          {next.map((s) => (
            <ConfirmDialog
              key={s}
              title={`Passer en « ${ORDER_STATUS_LABEL[s]} » ?`}
              description={
                s === "ANNULEE" || s === "REMBOURSEE"
                  ? "Les articles seront remis en stock s'ils avaient été décomptés. Cette action est définitive."
                  : s === "PAYEE"
                    ? "À utiliser pour un paiement reçu hors ligne. Le stock sera décompté."
                    : s === "LIVREE" && method === "LIVRAISON"
                      ? "Confirme la remise du colis et l'encaissement du paiement en espèces."
                      : undefined
              }
              confirmLabel="Confirmer"
              destructive={DESTRUCTIVE.includes(s)}
              onConfirm={async () =>
                notify(await updateOrderStatusAction({ orderId, status: s, note: value }))
              }
              trigger={
                <Button variant={DESTRUCTIVE.includes(s) ? "outline" : "default"} size="sm">
                  {ORDER_STATUS_LABEL[s]}
                </Button>
              }
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Statut final : aucune action possible.</p>
      )}

      <div className="space-y-2">
        <Label htmlFor="adminNote">Note interne (non visible par le client)</Label>
        <Textarea
          id="adminNote"
          rows={3}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="ex. Amana — suivi n° …"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={saving}
          disabled={value === note}
          onClick={() => start(async () => notify(await saveOrderNoteAction(orderId, value)))}
        >
          Enregistrer la note
        </Button>
      </div>
    </div>
  );
}

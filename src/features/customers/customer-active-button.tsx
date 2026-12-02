"use client";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { setCustomerActiveAction } from "@/features/customers/actions";
import { notify } from "@/lib/notify";

export function CustomerActiveButton({ id, active, name }: { id: string; active: boolean; name: string }) {
  return (
    <ConfirmDialog
      title={active ? "Désactiver ce compte ?" : "Réactiver ce compte ?"}
      description={
        active
          ? `${name} ne pourra plus se connecter. Ses commandes sont conservées.`
          : `${name} pourra de nouveau se connecter.`
      }
      confirmLabel={active ? "Désactiver" : "Réactiver"}
      destructive={active}
      onConfirm={async () => notify(await setCustomerActiveAction(id, !active))}
      trigger={
        <Button variant="outline" size="sm">
          {active ? "Désactiver le compte" : "Réactiver le compte"}
        </Button>
      }
    />
  );
}

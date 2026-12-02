"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deletePromotionAction, togglePromotionAction } from "@/features/promotions/actions";
import { notify } from "@/lib/notify";

export function PromotionToggle({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={active ? "Désactiver le code" : "Activer le code"}
      disabled={pending}
      onClick={() => start(async () => notify(await togglePromotionAction(id, !active)))}
      className="disabled:opacity-50"
    >
      <span
        className={`relative block h-5 w-9 transition-colors ${active ? "bg-foreground" : "bg-foreground/20"}`}
      >
        <span
          className={`absolute top-0.5 size-4 bg-card transition-transform ${active ? "translate-x-[18px]" : "translate-x-0.5"}`}
        />
      </span>
    </button>
  );
}

export function DeletePromotionButton({ id, code }: { id: string; code: string }) {
  return (
    <ConfirmDialog
      title="Supprimer ce code ?"
      description={`Le code ${code} ne pourra plus être utilisé. Les commandes passées conservent la remise appliquée.`}
      confirmLabel="Supprimer"
      destructive
      onConfirm={async () => notify(await deletePromotionAction(id))}
      trigger={
        <Button variant="ghost" size="icon" aria-label={`Supprimer ${code}`}>
          <Trash2 />
        </Button>
      }
    />
  );
}

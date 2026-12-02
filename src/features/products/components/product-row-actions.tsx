"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteProductAction, setProductActiveAction } from "@/features/products/actions";
import { notify } from "@/lib/notify";

/** Interrupteur « en ligne / hors ligne » directement dans la liste. */
export function ProductActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={active ? "Désactiver le produit" : "Activer le produit"}
      disabled={pending}
      onClick={() => start(async () => notify(await setProductActiveAction(id, !active)))}
      className="group flex items-center gap-2 disabled:opacity-50"
    >
      <span className={`relative h-5 w-9 transition-colors ${active ? "bg-foreground" : "bg-foreground/20"}`}>
        <span
          className={`absolute top-0.5 size-4 bg-card transition-transform duration-200 ${active ? "translate-x-[18px]" : "translate-x-0.5"}`}
        />
      </span>
      <span className="eyebrow text-muted-foreground">{active ? "En ligne" : "Masqué"}</span>
    </button>
  );
}

export function ProductRowActions({ id, name }: { id: string; name: string }) {
  return (
    <div className="flex justify-end gap-1">
      <Button asChild variant="ghost" size="icon" aria-label={`Modifier ${name}`}>
        <Link href={`/admin/produits/${id}`}>
          <Pencil />
        </Link>
      </Button>
      <ConfirmDialog
        title="Supprimer ce produit ?"
        description={
          <>
            « {name} » sera supprimé. S&apos;il a déjà été commandé, il sera archivé (masqué mais conservé
            pour l&apos;historique des commandes).
          </>
        }
        confirmLabel="Supprimer"
        destructive
        onConfirm={async () => notify(await deleteProductAction(id))}
        trigger={
          <Button variant="ghost" size="icon" aria-label={`Supprimer ${name}`}>
            <Trash2 />
          </Button>
        }
      />
    </div>
  );
}

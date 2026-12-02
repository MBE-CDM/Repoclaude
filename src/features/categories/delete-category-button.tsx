"use client";

import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteCategoryAction } from "@/features/categories/actions";
import { notify } from "@/lib/notify";

export function DeleteCategoryButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmDialog
      title="Supprimer la catégorie ?"
      description={`« ${name} » sera supprimée. Une catégorie contenant des produits ne peut pas être supprimée.`}
      confirmLabel="Supprimer"
      destructive
      onConfirm={async () => notify(await deleteCategoryAction(id))}
      trigger={
        <Button variant="ghost" size="icon" aria-label={`Supprimer ${name}`}>
          <Trash2 />
        </Button>
      }
    />
  );
}

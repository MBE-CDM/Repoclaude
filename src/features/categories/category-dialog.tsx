"use client";

import * as React from "react";
import { useFormState } from "react-dom";

import { FormField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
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
import { saveCategoryAction } from "@/features/categories/actions";
import { useActionToast } from "@/hooks/use-action-toast";
import { type ActionResult } from "@/lib/action-result";

export type CategoryValues = {
  id?: string;
  name: string;
  slug: string;
  gender: "HOMME" | "FEMME" | "UNISEXE";
  parentId: string | null;
  position: number;
};

function CategoryForm({
  initial,
  parents,
  onDone,
}: {
  initial: CategoryValues;
  parents: { id: string; label: string }[];
  onDone: () => void;
}) {
  const [state, action] = useFormState<ActionResult, FormData>(saveCategoryAction, { ok: false });
  useActionToast(state);
  React.useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  const e = state.fieldErrors;

  return (
    <form action={action} className="space-y-6">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <FormField label="Nom" name="name" defaultValue={initial.name} errors={e?.name} required autoFocus />
      <FormField
        label="Slug (URL)"
        name="slug"
        defaultValue={initial.slug}
        hint="Laisser vide pour le générer automatiquement."
        errors={e?.slug}
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="gender">Genre</Label>
          <NativeSelect id="gender" name="gender" defaultValue={initial.gender}>
            <option value="FEMME">Femme</option>
            <option value="HOMME">Homme</option>
            <option value="UNISEXE">Unisexe</option>
          </NativeSelect>
        </div>
        <FormField
          label="Ordre d'affichage"
          name="position"
          type="number"
          min={0}
          defaultValue={initial.position}
          errors={e?.position}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="parentId">Catégorie parente (facultatif)</Label>
        <NativeSelect id="parentId" name="parentId" defaultValue={initial.parentId ?? ""}>
          <option value="">Aucune (catégorie principale)</option>
          {parents
            .filter((p) => p.id !== initial.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
        </NativeSelect>
        {e?.parentId && <p className="text-sm text-destructive">{e.parentId[0]}</p>}
      </div>
      <SubmitButton className="w-full">{initial.id ? "Enregistrer" : "Créer la catégorie"}</SubmitButton>
    </form>
  );
}

/** Création / modification d'une catégorie dans une fenêtre modale. */
export function CategoryDialog({
  trigger,
  initial,
  parents,
}: {
  trigger: React.ReactNode;
  initial?: CategoryValues;
  parents: { id: string; label: string }[];
}) {
  const [open, setOpen] = React.useState(false);
  const close = React.useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial?.id ? "Modifier la catégorie" : "Nouvelle catégorie"}</DialogTitle>
          <DialogDescription>
            Les catégories organisent le catalogue et les filtres de la boutique.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <CategoryForm
            initial={initial ?? { name: "", slug: "", gender: "FEMME", parentId: null, position: 0 }}
            parents={parents}
            onDone={close}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

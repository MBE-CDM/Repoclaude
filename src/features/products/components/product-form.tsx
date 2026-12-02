"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Panel } from "@/components/admin/page-header";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { saveProductAction } from "@/features/products/actions";
import { ImageManager, type ManagedImage } from "@/features/products/components/image-manager";
import { VariantsEditor, newKey, type EditableVariant } from "@/features/products/components/variants-editor";
import { slugify } from "@/lib/slug";

export type ProductFormValues = {
  id?: string;
  name: string;
  slug: string;
  description: string;
  price: string;
  salePrice: string;
  categoryId: string;
  active: boolean;
  featured: boolean;
  images: ManagedImage[];
  variants: Omit<EditableVariant, "key">[];
};

/** Formulaire produit (création et modification) sur une page dédiée. */
export function ProductForm({
  initial,
  categories,
}: {
  initial: ProductFormValues;
  categories: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [values, setValues] = React.useState({
    ...initial,
    variants: initial.variants.map((v) => ({ ...v, key: newKey() })),
  });
  const [slugTouched, setSlugTouched] = React.useState(!!initial.id);
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [saving, setSaving] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);

  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setDirty(true);
  };

  // Avertit avant de quitter la page avec des modifications non enregistrées
  React.useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const price = Number(values.price.replace(",", "."));
  const sale = Number(values.salePrice.replace(",", "."));
  const pct =
    values.salePrice && price > 0 && sale > 0 && sale < price
      ? Math.round(((price - sale) / price) * 100)
      : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await saveProductAction({
        id: values.id,
        name: values.name,
        slug: values.slug,
        description: values.description,
        price: values.price,
        salePrice: values.salePrice,
        categoryId: values.categoryId,
        active: values.active,
        featured: values.featured,
        images: values.images,
        variants: values.variants.map(({ key: _key, ...v }) => v),
      });
      setErrors(result.fieldErrors ?? {});
      if (!result.ok) {
        toast.error(result.message);
        document
          .querySelector("[aria-invalid=true]")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      toast.success(result.message);
      setDirty(false);
      if (!values.id && result.data) router.replace(`/admin/produits/${result.data.id}`);
      else router.refresh();
    } catch {
      toast.error("Enregistrement impossible. Vérifiez votre connexion et réessayez.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6 pb-24" noValidate>
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel title="Informations">
            <div className="space-y-6">
              <FormField
                label="Nom du produit"
                name="name"
                value={values.name}
                onChange={(e) => {
                  set("name", e.target.value);
                  if (!slugTouched) set("slug", slugify(e.target.value));
                }}
                errors={errors.name}
                required
              />
              <FormField
                label="Adresse de la page (slug)"
                name="slug"
                value={values.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value);
                }}
                hint={`/produit/${values.slug || "…"}`}
                errors={errors.slug}
              />
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  rows={6}
                  value={values.description}
                  onChange={(e) => set("description", e.target.value)}
                  aria-invalid={!!errors.description || undefined}
                />
                {errors.description && <p className="text-sm text-destructive">{errors.description[0]}</p>}
              </div>
            </div>
          </Panel>

          <Panel title="Images">
            <ImageManager images={values.images} onChange={(imgs) => set("images", imgs)} />
            {errors.images && <p className="mt-3 text-sm text-destructive">{errors.images[0]}</p>}
          </Panel>

          <Panel title="Variantes & stock">
            <VariantsEditor
              variants={values.variants}
              onChange={(v) => set("variants", v)}
              productName={values.name}
              errors={errors}
            />
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Prix (MAD TTC)">
            <div className="space-y-6">
              <FormField
                label="Prix"
                name="price"
                inputMode="decimal"
                value={values.price}
                onChange={(e) => set("price", e.target.value)}
                errors={errors.price}
                required
              />
              <FormField
                label="Prix promo (prix barré)"
                name="salePrice"
                inputMode="decimal"
                value={values.salePrice}
                onChange={(e) => set("salePrice", e.target.value)}
                hint={pct ? `Remise affichée : -${pct} %` : "Laisser vide si pas de promotion."}
                errors={errors.salePrice}
              />
              {pct && <p className="eyebrow text-accent">Badge « -{pct} % » affiché en boutique</p>}
            </div>
          </Panel>

          <Panel title="Organisation">
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="categoryId">Catégorie</Label>
                <NativeSelect
                  id="categoryId"
                  value={values.categoryId}
                  onChange={(e) => set("categoryId", e.target.value)}
                  aria-invalid={!!errors.categoryId || undefined}
                >
                  <option value="">Choisir…</option>
                  {categories.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
                {errors.categoryId && <p className="text-sm text-destructive">{errors.categoryId[0]}</p>}
              </div>
              <CheckboxField
                name="active"
                label="En ligne"
                hint="Visible et achetable en boutique."
                checked={values.active}
                onChange={(e) => set("active", e.target.checked)}
              />
              <CheckboxField
                name="featured"
                label="Mettre en avant"
                hint="Affiché en priorité sur l'accueil."
                checked={values.featured}
                onChange={(e) => set("featured", e.target.checked)}
              />
            </div>
          </Panel>
        </div>
      </div>

      {/* Barre d'enregistrement fixe */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-[1400px] items-center justify-end gap-3 px-4 py-3 md:px-8 lg:px-10">
          {dirty && (
            <span className="mr-auto text-xs text-muted-foreground">Modifications non enregistrées</span>
          )}
          <Button type="button" variant="outline" onClick={() => router.push("/admin/produits")}>
            Retour
          </Button>
          <Button type="submit" loading={saving}>
            {values.id ? "Enregistrer" : "Créer le produit"}
          </Button>
        </div>
      </div>
    </form>
  );
}

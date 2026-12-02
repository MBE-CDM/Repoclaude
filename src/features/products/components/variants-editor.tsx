"use client";

import * as React from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SIZES } from "@/features/products/schemas";
import { slugify } from "@/lib/slug";
import { cn } from "@/lib/utils";

export type EditableVariant = {
  key: string; // identifiant local (React)
  id?: string; // id en base si existante
  size: (typeof SIZES)[number];
  color: string;
  colorHex: string;
  sku: string;
  stock: string;
};

const cellInput =
  "h-9 w-full border-0 border-b border-transparent bg-transparent px-1 text-sm font-light hover:border-foreground/20 focus-visible:border-foreground focus-visible:outline-none aria-[invalid=true]:border-destructive";

export function newKey() {
  return Math.random().toString(36).slice(2, 10);
}

/** SKU lisible : initiales du produit - 3 lettres couleur - taille. */
export function buildSku(productName: string, color: string, size: string) {
  const prefix =
    slugify(productName)
      .split("-")
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 5) || "PRD";
  return `${prefix}-${slugify(color).slice(0, 3).toUpperCase() || "COL"}-${size}`;
}

/**
 * Éditeur des variantes (taille × couleur) et du stock, avec un générateur
 * pour créer toutes les combinaisons d'un coup.
 */
export function VariantsEditor({
  variants,
  onChange,
  productName,
  errors,
}: {
  variants: EditableVariant[];
  onChange: (v: EditableVariant[]) => void;
  productName: string;
  errors?: Record<string, string[] | undefined>;
}) {
  const [genSizes, setGenSizes] = React.useState<string[]>(["S", "M", "L", "XL"]);
  const [genColor, setGenColor] = React.useState("");
  const [genHex, setGenHex] = React.useState("#141210");
  const [genStock, setGenStock] = React.useState("10");

  const update = (key: string, patch: Partial<EditableVariant>) =>
    onChange(variants.map((v) => (v.key === key ? { ...v, ...patch } : v)));

  function generate() {
    const color = genColor.trim();
    if (!color || genSizes.length === 0) return;
    const existing = new Set(variants.map((v) => `${v.size}|${v.color.toLowerCase()}`));
    const added = SIZES.filter(
      (s) => genSizes.includes(s) && !existing.has(`${s}|${color.toLowerCase()}`),
    ).map((size) => ({
      key: newKey(),
      size,
      color,
      colorHex: genHex,
      sku: buildSku(productName, color, size),
      stock: genStock || "0",
    }));
    onChange([...variants, ...added]);
    setGenColor("");
  }

  const err = (i: number, field: string) => errors?.[`variants.${i}.${field}`]?.[0];
  const totalStock = variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);

  return (
    <div className="space-y-6">
      {/* Générateur */}
      <div className="space-y-4 bg-secondary/60 p-4">
        <p className="eyebrow flex items-center gap-2">
          <Wand2 className="size-3.5" /> Générer des variantes
        </p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tailles">
          {SIZES.map((s) => {
            const on = genSizes.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => setGenSizes(on ? genSizes.filter((x) => x !== s) : [...genSizes, s])}
                className={cn(
                  "h-9 min-w-11 border px-2 text-xs tracking-[0.1em] transition-colors",
                  on
                    ? "border-foreground bg-foreground text-background"
                    : "border-foreground/25 hover:border-foreground",
                )}
              >
                {s}
              </button>
            );
          })}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_8rem_auto] sm:items-end">
          <label>
            <span className="eyebrow mb-1 block text-muted-foreground">Couleur</span>
            <input
              value={genColor}
              onChange={(e) => setGenColor(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  generate();
                }
              }}
              placeholder="ex. Beige"
              className={cellInput + " border-foreground/30"}
            />
          </label>
          <label className="flex items-end gap-2">
            <span className="sr-only">Teinte</span>
            <input
              type="color"
              value={genHex}
              onChange={(e) => setGenHex(e.target.value)}
              className="h-9 w-12 cursor-pointer border border-foreground/20 bg-transparent p-0.5"
            />
          </label>
          <label>
            <span className="eyebrow mb-1 block text-muted-foreground">Stock initial</span>
            <input
              value={genStock}
              onChange={(e) => setGenStock(e.target.value)}
              inputMode="numeric"
              className={cellInput + " border-foreground/30"}
            />
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={generate}
            disabled={!genColor.trim() || !genSizes.length}
          >
            <Plus /> Ajouter
          </Button>
        </div>
      </div>

      {/* Tableau */}
      {variants.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-foreground/15">
                {["Couleur", "Taille", "SKU", "Stock", ""].map((h) => (
                  <th key={h} className="eyebrow h-9 px-1 text-left text-muted-foreground">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {variants.map((v, i) => (
                <tr key={v.key} className="border-b border-foreground/10 align-top">
                  <td className="py-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={v.colorHex || "#141210"}
                        onChange={(e) => update(v.key, { colorHex: e.target.value })}
                        className="h-7 w-7 shrink-0 cursor-pointer border border-foreground/20 bg-transparent p-0"
                        aria-label={`Teinte ${v.color}`}
                      />
                      <input
                        value={v.color}
                        onChange={(e) => update(v.key, { color: e.target.value })}
                        aria-label="Couleur"
                        aria-invalid={!!err(i, "color") || undefined}
                        className={cellInput}
                      />
                    </div>
                    {err(i, "color") && <p className="px-1 text-xs text-destructive">{err(i, "color")}</p>}
                  </td>
                  <td className="w-24 py-1.5">
                    <select
                      value={v.size}
                      onChange={(e) => update(v.key, { size: e.target.value as EditableVariant["size"] })}
                      aria-label="Taille"
                      aria-invalid={!!err(i, "size") || undefined}
                      className={cellInput}
                    >
                      {SIZES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    {err(i, "size") && <p className="px-1 text-xs text-destructive">{err(i, "size")}</p>}
                  </td>
                  <td className="py-1.5">
                    <input
                      value={v.sku}
                      onChange={(e) => update(v.key, { sku: e.target.value.toUpperCase() })}
                      aria-label="SKU"
                      aria-invalid={!!err(i, "sku") || undefined}
                      className={cellInput + " font-mono text-xs"}
                    />
                    {err(i, "sku") && <p className="px-1 text-xs text-destructive">{err(i, "sku")}</p>}
                  </td>
                  <td className="w-24 py-1.5">
                    <input
                      value={v.stock}
                      onChange={(e) => update(v.key, { stock: e.target.value })}
                      inputMode="numeric"
                      aria-label="Stock"
                      aria-invalid={!!err(i, "stock") || undefined}
                      className={cn(cellInput, "tabular-nums", Number(v.stock) === 0 && "text-accent")}
                    />
                    {err(i, "stock") && <p className="px-1 text-xs text-destructive">{err(i, "stock")}</p>}
                  </td>
                  <td className="w-10 py-1.5 text-right">
                    <button
                      type="button"
                      onClick={() => onChange(variants.filter((x) => x.key !== v.key))}
                      className="p-2 text-muted-foreground hover:text-destructive"
                      aria-label={`Supprimer ${v.color} ${v.size}`}
                    >
                      <Trash2 className="size-4 stroke-[1.25]" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="pt-3 text-xs text-muted-foreground">
            {variants.length} variante(s) · stock total <span className="tabular-nums">{totalStock}</span>
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Aucune variante. Utilisez le générateur ci-dessus.</p>
      )}
      {errors?.variants && <p className="text-sm text-destructive">{errors.variants[0]}</p>}
    </div>
  );
}

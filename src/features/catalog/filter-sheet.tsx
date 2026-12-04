"use client";

import * as React from "react";
import { sizeLabel } from "@/lib/sizes";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Sheet, SheetContent, SheetDescription, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type Facets = { sizes: string[]; colors: { name: string; hex: string | null }[] };

/** Panneau de filtres (taille, couleur, prix, promo). Les choix sont appliqués à l'URL. */
export function FilterSheet({
  facets,
  activeCount,
  total,
}: {
  facets: Facets;
  activeCount: number;
  total: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();

  const initial = React.useCallback(
    () => ({
      sizes: (params.get("taille") ?? "").split(",").filter(Boolean),
      colors: (params.get("couleur") ?? "").split(",").filter(Boolean),
      min: params.get("prixMin") ?? "",
      max: params.get("prixMax") ?? "",
      promo: params.get("promo") === "1",
    }),
    [params],
  );
  const [state, setState] = React.useState(initial);
  React.useEffect(() => {
    if (open) setState(initial());
  }, [open, initial]);

  const toggle = (key: "sizes" | "colors", value: string) =>
    setState((s) => ({
      ...s,
      [key]: s[key].includes(value) ? s[key].filter((v) => v !== value) : [...s[key], value],
    }));

  function apply(clear = false) {
    const next = new URLSearchParams(params.toString());
    for (const k of ["taille", "couleur", "prixMin", "prixMax", "promo", "page"]) next.delete(k);
    if (!clear) {
      if (state.sizes.length) next.set("taille", state.sizes.join(","));
      if (state.colors.length) next.set("couleur", state.colors.join(","));
      if (state.min) next.set("prixMin", state.min);
      if (state.max) next.set("prixMax", state.max);
      if (state.promo) next.set("promo", "1");
    }
    const qs = next.toString();
    start(() => router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    setOpen(false);
  }

  const priceInput =
    "h-11 w-full border-0 border-b border-foreground/30 bg-transparent text-sm font-light focus-visible:border-foreground focus-visible:outline-none";

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" className="eyebrow flex items-center gap-2" aria-busy={pending}>
          <SlidersHorizontal className="size-4 stroke-[1.25]" />
          Filtrer {activeCount > 0 && <span className="tabular-nums">({activeCount})</span>}
        </button>
      </SheetTrigger>
      <SheetContent title="Filtrer" aria-describedby="filter-desc">
        <SheetDescription id="filter-desc" className="sr-only">
          Affinez la sélection par taille, couleur, prix et promotion.
        </SheetDescription>
        <div className="flex-1 space-y-10 overflow-y-auto px-6 py-8">
          {facets.sizes.length > 0 && (
            <fieldset className="space-y-4">
              <legend className="eyebrow mb-4">Taille</legend>
              <div className="grid grid-cols-6 border-l border-t border-foreground/15">
                {facets.sizes.map((s) => {
                  const on = state.sizes.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle("sizes", s)}
                      className={cn(
                        "h-12 border-b border-r border-foreground/15 text-xs tracking-[0.1em] transition-colors",
                        on ? "bg-foreground text-background" : "hover:bg-card",
                      )}
                    >
                      {sizeLabel(s)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {facets.colors.length > 0 && (
            <fieldset>
              <legend className="eyebrow mb-4">Couleur</legend>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                {facets.colors.map((c) => {
                  const on = state.colors.includes(c.name);
                  return (
                    <button
                      key={c.name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle("colors", c.name)}
                      className="flex items-center gap-3 text-left text-sm"
                    >
                      <span
                        className={cn(
                          "size-5 border p-[2px] transition-colors",
                          on ? "border-foreground" : "border-foreground/15",
                        )}
                      >
                        <span className="block size-full" style={{ backgroundColor: c.hex ?? undefined }} />
                      </span>
                      <span className={on ? "underline underline-offset-4" : ""}>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className="eyebrow mb-4">Prix (MAD)</legend>
            <div className="grid grid-cols-2 gap-6">
              <label>
                <span className="sr-only">Prix minimum</span>
                <input
                  inputMode="numeric"
                  placeholder="Min."
                  value={state.min}
                  onChange={(e) => setState((s) => ({ ...s, min: e.target.value.replace(/[^\d]/g, "") }))}
                  className={priceInput}
                />
              </label>
              <label>
                <span className="sr-only">Prix maximum</span>
                <input
                  inputMode="numeric"
                  placeholder="Max."
                  value={state.max}
                  onChange={(e) => setState((s) => ({ ...s, max: e.target.value.replace(/[^\d]/g, "") }))}
                  className={priceInput}
                />
              </label>
            </div>
          </fieldset>

          <CheckboxField
            name="promo"
            label="Uniquement les promotions"
            checked={state.promo}
            onChange={(e) => setState((s) => ({ ...s, promo: e.target.checked }))}
          />
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-foreground/10 p-6">
          <Button variant="outline" onClick={() => apply(true)}>
            Effacer
          </Button>
          <Button onClick={() => apply()}>Appliquer</Button>
        </div>
        <p className="sr-only" aria-live="polite">
          {total} articles actuellement affichés
        </p>
      </SheetContent>
    </Sheet>
  );
}

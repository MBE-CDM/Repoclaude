"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type SizeOption = { size: string; stock: number };

/**
 * Sélecteur de taille en grille de cases fines. Tailles en rupture barrées
 * et non sélectionnables ; « Dernières pièces » sous 3 unités.
 */
export function SizeSelector({
  options,
  value,
  onChange,
}: {
  options: SizeOption[];
  value?: string;
  onChange?: (size: string) => void;
}) {
  const [selected, setSelected] = React.useState(value);
  const current = options.find((o) => o.size === selected);
  return (
    <fieldset className="space-y-3">
      <div className="flex items-baseline justify-between">
        <legend className="eyebrow">Taille</legend>
        <button type="button" className="eyebrow link-underline text-muted-foreground">
          Guide des tailles
        </button>
      </div>
      <div className="grid grid-cols-6 border-l border-t border-foreground/15">
        {options.map((o) => {
          const out = o.stock === 0;
          const active = o.size === selected;
          return (
            <button
              key={o.size}
              type="button"
              disabled={out}
              aria-pressed={active}
              onClick={() => {
                setSelected(o.size);
                onChange?.(o.size);
              }}
              className={cn(
                "relative h-12 border-b border-r border-foreground/15 text-xs tracking-[0.1em] transition-colors",
                active ? "bg-foreground text-background" : "hover:bg-card",
                out && "cursor-not-allowed text-muted-foreground/50",
              )}
            >
              {o.size}
              {out && (
                <span
                  aria-hidden
                  className="absolute inset-0 m-auto h-px w-8 -rotate-[24deg] bg-muted-foreground/40"
                />
              )}
              {out && <span className="sr-only"> (épuisé)</span>}
            </button>
          );
        })}
      </div>
      <p className="h-4 text-xs text-muted-foreground" aria-live="polite">
        {current && current.stock <= 3 ? `Dernières pièces : plus que ${current.stock} en stock` : ""}
      </p>
    </fieldset>
  );
}

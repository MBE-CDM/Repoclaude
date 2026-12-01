"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type ColorOption = { name: string; hex: string | null };

/** Sélection de couleur : carrés unis, nom de la couleur affiché en clair. */
export function ColorSelector({
  options,
  value,
  onChange,
}: {
  options: ColorOption[];
  value?: string;
  onChange?: (name: string) => void;
}) {
  const [selected, setSelected] = React.useState(value ?? options[0]?.name);
  return (
    <fieldset className="space-y-3">
      <legend className="eyebrow">
        Couleur <span className="text-muted-foreground">— {selected}</span>
      </legend>
      <div className="flex gap-2">
        {options.map((c) => (
          <button
            key={c.name}
            type="button"
            aria-label={c.name}
            aria-pressed={c.name === selected}
            onClick={() => {
              setSelected(c.name);
              onChange?.(c.name);
            }}
            className={cn(
              "size-9 p-[3px] ring-1 ring-transparent transition-all",
              c.name === selected ? "ring-foreground" : "hover:ring-foreground/30",
            )}
          >
            <span
              className="block size-full border border-foreground/10"
              style={{ backgroundColor: c.hex ?? undefined }}
            />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

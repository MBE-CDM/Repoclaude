"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import * as React from "react";

/**
 * Barre de filtres : recherche texte (avec délai) + listes déroulantes.
 * Tout est reflété dans l'URL, donc partageable et compatible bouton retour.
 */
export function FilterBar({
  placeholder = "Rechercher…",
  filters = [],
}: {
  placeholder?: string;
  filters?: { name: string; label: string; options: { value: string; label: string }[] }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = React.useState(params.get("q") ?? "");
  const [pending, startTransition] = React.useTransition();

  const update = React.useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete("page");
      startTransition(() => router.replace(`${pathname}?${next.toString()}`));
    },
    [params, pathname, router],
  );

  React.useEffect(() => {
    if (q === (params.get("q") ?? "")) return;
    const t = setTimeout(() => update("q", q.trim()), 300);
    return () => clearTimeout(t);
  }, [q, params, update]);

  return (
    <div className="mb-5 flex flex-wrap items-end gap-4" aria-busy={pending}>
      <label className="relative min-w-56 flex-1">
        <span className="sr-only">{placeholder}</span>
        <Search className="absolute left-0 top-1/2 size-4 -translate-y-1/2 stroke-[1.25] text-muted-foreground" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          className="h-10 w-full border-0 border-b border-foreground/30 bg-transparent pl-7 text-sm font-light focus-visible:border-foreground focus-visible:outline-none"
        />
      </label>
      {filters.map((f) => (
        <label key={f.name} className="min-w-40">
          <span className="eyebrow mb-1 block text-muted-foreground">{f.label}</span>
          <select
            value={params.get(f.name) ?? ""}
            onChange={(e) => update(f.name, e.target.value)}
            className="h-10 w-full border-0 border-b border-foreground/30 bg-transparent text-sm font-light focus-visible:border-foreground focus-visible:outline-none"
          >
            <option value="">Tous</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      {pending && <span className="eyebrow pb-3 text-muted-foreground">Chargement…</span>}
    </div>
  );
}

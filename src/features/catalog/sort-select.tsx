"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { SORTS } from "@/features/catalog/params";

export function SortSelect() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <label className="eyebrow flex items-center gap-2">
      <span className="hidden text-muted-foreground sm:inline">Trier</span>
      <select
        value={params.get("tri") ?? "nouveautes"}
        onChange={(e) => {
          const next = new URLSearchParams(params.toString());
          if (e.target.value === "nouveautes") next.delete("tri");
          else next.set("tri", e.target.value);
          next.delete("page");
          const qs = next.toString();
          router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
        }}
        className="eyebrow cursor-pointer border-0 bg-transparent pr-1 focus-visible:outline-none"
      >
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}

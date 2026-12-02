"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Filtre par période (du / au), reflété dans l'URL. */
export function DateRangeFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  };
  const input =
    "h-10 border-0 border-b border-foreground/30 bg-transparent text-sm font-light focus-visible:border-foreground focus-visible:outline-none";
  return (
    <div className="mb-5 flex flex-wrap items-end gap-4">
      <label>
        <span className="eyebrow mb-1 block text-muted-foreground">Du</span>
        <input
          type="date"
          className={input}
          value={params.get("from") ?? ""}
          onChange={(e) => set("from", e.target.value)}
        />
      </label>
      <label>
        <span className="eyebrow mb-1 block text-muted-foreground">Au</span>
        <input
          type="date"
          className={input}
          value={params.get("to") ?? ""}
          onChange={(e) => set("to", e.target.value)}
        />
      </label>
    </div>
  );
}

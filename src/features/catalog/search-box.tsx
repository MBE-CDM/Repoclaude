"use client";

import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

/** Champ de recherche plein largeur (style éditorial). */
export function SearchBox({ initial = "", autoFocus = true }: { initial?: string; autoFocus?: boolean }) {
  const router = useRouter();
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        router.push(q ? `/recherche?q=${encodeURIComponent(q)}` : "/recherche");
      }}
      className="relative"
    >
      <label htmlFor="site-search" className="sr-only">
        Rechercher un article
      </label>
      <input
        id="site-search"
        name="q"
        type="search"
        defaultValue={initial}
        autoFocus={autoFocus}
        placeholder="Rechercher"
        className="font-text-2xl h-16 w-full border-0 border-b border-foreground bg-transparent pr-12 font-light font-normal placeholder:text-muted-foreground/60 focus-visible:outline-none md:text-4xl"
      />
      <button
        type="submit"
        className="absolute right-0 top-1/2 -translate-y-1/2 p-2"
        aria-label="Lancer la recherche"
      >
        <Search className="size-5 stroke-[1.25]" />
      </button>
    </form>
  );
}

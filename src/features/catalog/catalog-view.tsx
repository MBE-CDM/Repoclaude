import Link from "next/link";

import { ProductCard } from "@/components/shop/product-card";
import { FilterSheet } from "@/features/catalog/filter-sheet";
import { SortSelect } from "@/features/catalog/sort-select";
import {
  activeFilterCount,
  parseCatalogParams,
  type CatalogFilters,
  type CatalogParams,
} from "@/features/catalog/params";
import { getFacets, searchCatalog } from "@/features/catalog/queries";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  eyebrow?: string;
  basePath: string;
  searchParams: CatalogParams;
  base?: Partial<CatalogFilters>;
  /** Liens de catégories affichés sous le titre. */
  categories?: { href: string; label: string; active: boolean }[];
  emptyMessage?: string;
};

/** Page catalogue générique (genre, catégorie, promotions, nouveautés, recherche). */
export async function CatalogView({
  title,
  eyebrow,
  basePath,
  searchParams,
  base,
  categories,
  emptyMessage,
}: Props) {
  const filters = parseCatalogParams(searchParams, base);
  const [{ products, total, page, pageCount }, facets] = await Promise.all([
    searchCatalog(filters),
    getFacets({ gender: filters.gender, categorySlug: filters.categorySlug }),
  ]);

  const pageHref = (p: number) => {
    const next = new URLSearchParams(
      Object.entries(searchParams).filter(([k, v]) => v && k !== "page") as [string, string][],
    );
    if (p > 1) next.set("page", String(p));
    const qs = next.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <div className="container pb-16 pt-10 md:pt-14">
      <header className="mb-8 space-y-6">
        <div className="space-y-2">
          {eyebrow && <p className="eyebrow text-muted-foreground">{eyebrow}</p>}
          <h1 className="display text-5xl md:text-6xl">{title}</h1>
        </div>
        {categories && categories.length > 0 && (
          <nav aria-label="Catégories" className="-mx-1 flex gap-x-6 gap-y-2 overflow-x-auto px-1 pb-1">
            {categories.map((c) => (
              <Link
                key={c.href}
                href={c.href}
                aria-current={c.active ? "page" : undefined}
                className={cn(
                  "eyebrow shrink-0 whitespace-nowrap pb-1",
                  c.active ? "border-b border-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {c.label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <div className="sticky top-16 z-30 -mx-[clamp(1rem,3.5vw,3rem)] mb-8 flex items-center justify-between border-y border-foreground/10 bg-background/95 px-[clamp(1rem,3.5vw,3rem)] py-3 backdrop-blur md:top-24">
        <p className="eyebrow text-muted-foreground" aria-live="polite">
          {total} article{total > 1 ? "s" : ""}
        </p>
        <div className="flex items-center gap-6">
          <SortSelect />
          <FilterSheet facets={facets} activeCount={activeFilterCount(searchParams)} total={total} />
        </div>
      </div>

      {products.length ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
          {products.map((p, i) => (
            <ProductCard key={p.id} product={p} priority={i < 4} />
          ))}
        </div>
      ) : (
        <div className="py-24 text-center">
          <p className="display text-3xl">Aucun article</p>
          <p className="mt-3 text-sm text-muted-foreground">
            {emptyMessage ?? "Aucun article ne correspond à ces critères. Essayez d'élargir les filtres."}
          </p>
          <Link href={basePath} className="eyebrow link-underline mt-8 inline-block">
            Effacer les filtres
          </Link>
        </div>
      )}

      {pageCount > 1 && (
        <nav aria-label="Pagination" className="mt-16 flex items-center justify-center gap-8">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="eyebrow link-underline">
              Précédent
            </Link>
          ) : (
            <span className="eyebrow opacity-30">Précédent</span>
          )}
          <span className="eyebrow tabular-nums text-muted-foreground">
            {page} / {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={pageHref(page + 1)} className="eyebrow link-underline">
              Suivant
            </Link>
          ) : (
            <span className="eyebrow opacity-30">Suivant</span>
          )}
        </nav>
      )}
    </div>
  );
}

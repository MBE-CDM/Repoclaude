import Link from "next/link";

/** Pagination basée sur l'URL (?page=N), en conservant les autres filtres. */
export function Pagination({
  page,
  pageCount,
  total,
  searchParams,
  basePath,
}: {
  page: number;
  pageCount: number;
  total: number;
  searchParams: Record<string, string | undefined>;
  basePath: string;
}) {
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (v && k !== "page") params.set(k, v);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return (
    <div className="flex items-center justify-between gap-4 pt-5 text-sm text-muted-foreground">
      <span>
        {total} résultat{total > 1 ? "s" : ""}
      </span>
      {pageCount > 1 && (
        <div className="flex items-center gap-4">
          {page > 1 ? (
            <Link href={href(page - 1)} className="eyebrow link-underline text-foreground">
              Précédent
            </Link>
          ) : (
            <span className="eyebrow opacity-40">Précédent</span>
          )}
          <span className="tabular-nums">
            {page} / {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={href(page + 1)} className="eyebrow link-underline text-foreground">
              Suivant
            </Link>
          ) : (
            <span className="eyebrow opacity-40">Suivant</span>
          )}
        </div>
      )}
    </div>
  );
}

export const PAGE_SIZE = 20;

export function parsePage(value: string | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

import { CatalogView } from "@/features/catalog/catalog-view";
import { type CatalogParams } from "@/features/catalog/params";
import { SearchBox } from "@/features/catalog/search-box";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recherche", robots: { index: false } };

export default function SearchPage({ searchParams }: { searchParams: CatalogParams }) {
  const q = searchParams.q?.trim() ?? "";
  return (
    <>
      <div className="container pt-10 md:pt-14">
        <SearchBox initial={q} />
      </div>
      {q ? (
        <CatalogView
          title={`« ${q} »`}
          eyebrow="Résultats pour"
          basePath="/recherche"
          searchParams={searchParams}
          emptyMessage="Aucun résultat. Vérifiez l'orthographe ou essayez un terme plus général (robe, jean, lin…)."
        />
      ) : (
        <p className="container py-16 text-sm text-muted-foreground">
          Recherchez un article, une matière ou une couleur.
        </p>
      )}
    </>
  );
}

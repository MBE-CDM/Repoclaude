import { CatalogView } from "@/features/catalog/catalog-view";
import { type CatalogParams } from "@/features/catalog/params";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nouveautés", description: "Les dernières pièces arrivées en boutique." };

export default function NewArrivalsPage({ searchParams }: { searchParams: CatalogParams }) {
  return (
    <CatalogView
      title="Nouveautés"
      eyebrow="Cette saison"
      basePath="/nouveautes"
      searchParams={searchParams}
      base={{ newOnly: true }}
    />
  );
}

import { CatalogView } from "@/features/catalog/catalog-view";
import { type CatalogParams } from "@/features/catalog/params";

export const dynamic = "force-dynamic";
export const metadata = { title: "Promotions", description: "Toutes nos pièces à prix réduit." };

export default function PromotionsPage({ searchParams }: { searchParams: CatalogParams }) {
  return (
    <CatalogView
      title="Promotions"
      eyebrow="Prix doux"
      basePath="/promotions"
      searchParams={{ tri: "remise", ...searchParams }}
      base={{ promoOnly: true }}
      emptyMessage="Pas de promotion en ce moment. Revenez bientôt !"
    />
  );
}

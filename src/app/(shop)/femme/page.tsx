import { GenderCatalogPage, genderCategoryMetadata } from "@/features/catalog/gender-page";
import { type CatalogParams } from "@/features/catalog/params";

export const dynamic = "force-dynamic";
export const generateMetadata = () => genderCategoryMetadata("femme");

export default function Page({ searchParams }: { searchParams: CatalogParams }) {
  return <GenderCatalogPage genderKey="femme" searchParams={searchParams} />;
}

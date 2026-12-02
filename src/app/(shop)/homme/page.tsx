import { GenderCatalogPage, genderCategoryMetadata } from "@/features/catalog/gender-page";
import { type CatalogParams } from "@/features/catalog/params";

export const dynamic = "force-dynamic";
export const generateMetadata = () => genderCategoryMetadata("homme");

export default function Page({ searchParams }: { searchParams: CatalogParams }) {
  return <GenderCatalogPage genderKey="homme" searchParams={searchParams} />;
}

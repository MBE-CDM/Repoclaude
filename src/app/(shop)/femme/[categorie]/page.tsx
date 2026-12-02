import { GenderCatalogPage, genderCategoryMetadata } from "@/features/catalog/gender-page";
import { type CatalogParams } from "@/features/catalog/params";

export const dynamic = "force-dynamic";

type Props = { params: { categorie: string }; searchParams: CatalogParams };

export const generateMetadata = ({ params }: Props) => genderCategoryMetadata("femme", params.categorie);

export default function Page({ params, searchParams }: Props) {
  return <GenderCatalogPage genderKey="femme" categoryParam={params.categorie} searchParams={searchParams} />;
}

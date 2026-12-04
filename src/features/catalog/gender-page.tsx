import { notFound } from "next/navigation";

import { CatalogView } from "@/features/catalog/catalog-view";
import { type CatalogParams } from "@/features/catalog/params";
import { getCategoriesForGender } from "@/features/catalog/queries";

const GENDERS = {
  femme: { value: "FEMME", label: "Femme" },
  homme: { value: "HOMME", label: "Homme" },
} as const;
export type GenderKey = keyof typeof GENDERS;

/** URL d'une catégorie : « femme-robes » → /femme/robes */
export function categoryPath(genderKey: GenderKey, slug: string) {
  return `/${genderKey}/${slug.startsWith(`${genderKey}-`) ? slug.slice(genderKey.length + 1) : slug}`;
}

/** Page « Femme » / « Homme », avec ou sans catégorie (/femme/robes). */
export async function GenderCatalogPage({
  genderKey,
  categoryParam,
  searchParams,
}: {
  genderKey: GenderKey;
  categoryParam?: string;
  searchParams: CatalogParams;
}) {
  const gender = GENDERS[genderKey];
  const categories = await getCategoriesForGender(gender.value);
  const current = categoryParam
    ? categories.find((c) => c.slug === `${genderKey}-${categoryParam}` || c.slug === categoryParam)
    : undefined;
  if (categoryParam && !current) notFound();

  return (
    <CatalogView
      title={current?.name ?? (genderKey === "homme" ? "Tous les produits" : gender.label)}
      eyebrow={current ? "Collection homme" : undefined}
      basePath={current ? categoryPath(genderKey, current.slug) : `/${genderKey}`}
      searchParams={searchParams}
      base={{ gender: gender.value, categorySlug: current?.slug }}
      categories={[
        { href: `/${genderKey}`, label: "Tous les produits", active: !current },
        ...categories.map((c) => ({
          href: categoryPath(genderKey, c.slug),
          label: c.name,
          active: c.id === current?.id,
        })),
      ]}
    />
  );
}

export async function genderCategoryMetadata(genderKey: GenderKey, categoryParam?: string) {
  const gender = GENDERS[genderKey];
  if (!categoryParam) {
    return {
      title: `${gender.label} — vêtements du quotidien`,
      description: `T-shirts, pantalons, vestes et essentiels ${gender.label.toLowerCase()}. Livraison au Maroc et à l'international.`,
    };
  }
  const categories = await getCategoriesForGender(gender.value);
  const c = categories.find((x) => x.slug === `${genderKey}-${categoryParam}` || x.slug === categoryParam);
  return c
    ? {
        title: `${c.name} ${gender.label.toLowerCase()}`,
        description: `${c.name} ${gender.label.toLowerCase()} : notre sélection de pièces du quotidien.`,
      }
    : {};
}

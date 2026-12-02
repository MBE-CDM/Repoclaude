/**
 * Paramètres d'URL du catalogue (partagés serveur / client).
 *   ?categorie=robes&taille=M,L&couleur=Noir,Beige&prixMin=100&prixMax=400&promo=1&tri=prix-asc&page=2
 */
export const SORTS = [
  { value: "nouveautes", label: "Nouveautés" },
  { value: "prix-asc", label: "Prix croissant" },
  { value: "prix-desc", label: "Prix décroissant" },
  { value: "remise", label: "Meilleures remises" },
] as const;
export type Sort = (typeof SORTS)[number]["value"];

export type CatalogParams = {
  categorie?: string;
  taille?: string;
  couleur?: string;
  prixMin?: string;
  prixMax?: string;
  promo?: string;
  tri?: string;
  page?: string;
  q?: string;
};

export type CatalogFilters = {
  gender?: "HOMME" | "FEMME";
  categorySlug?: string;
  sizes: string[];
  colors: string[];
  minPrice?: number; // centimes
  maxPrice?: number;
  promoOnly: boolean;
  newOnly: boolean;
  query?: string;
  sort: Sort;
  page: number;
};

const SIZE_SET = new Set(["XS", "S", "M", "L", "XL", "XXL"]);
const list = (v?: string) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
const mad = (v?: string) => {
  const n = Number((v ?? "").replace(",", "."));
  return v && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
};

export function parseCatalogParams(sp: CatalogParams, base: Partial<CatalogFilters> = {}): CatalogFilters {
  const page = Number(sp.page);
  const sort = SORTS.some((s) => s.value === sp.tri) ? (sp.tri as Sort) : "nouveautes";
  return {
    sizes: list(sp.taille).filter((s) => SIZE_SET.has(s)),
    colors: list(sp.couleur).map((c) => c.slice(0, 40)),
    minPrice: mad(sp.prixMin),
    maxPrice: mad(sp.prixMax),
    promoOnly: sp.promo === "1",
    newOnly: false,
    query: sp.q?.trim().slice(0, 80) || undefined,
    categorySlug: sp.categorie?.slice(0, 80) || undefined,
    sort,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    ...base,
  };
}

/** Nombre de filtres actifs (pour le badge du bouton « Filtrer »). */
export function activeFilterCount(sp: CatalogParams): number {
  return (
    list(sp.taille).length +
    list(sp.couleur).length +
    (sp.prixMin || sp.prixMax ? 1 : 0) +
    (sp.promo === "1" ? 1 : 0)
  );
}

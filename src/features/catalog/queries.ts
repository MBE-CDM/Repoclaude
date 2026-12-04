import "server-only";
import { type Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { effectivePrice } from "@/lib/money";
import { type ProductCardData } from "@/components/shop/product-card";
import { type CatalogFilters } from "@/features/catalog/params";

export const CATALOG_PAGE_SIZE = 24;
const NEW_DAYS = 30;

/**
 * Produits visibles en boutique : actifs et non archivés. Les articles
 * entièrement épuisés restent visibles avec le badge « Épuisé ».
 */
export const visibleProduct: Prisma.ProductWhereInput = {
  active: true,
  deletedAt: null,
  variants: { some: {} },
};

const cardInclude = {
  images: { orderBy: { position: "asc" }, take: 2 },
  variants: { select: { color: true, colorHex: true, stock: true } },
} satisfies Prisma.ProductInclude;

type CardSource = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

export function toCard(p: CardSource): ProductCardData & { id: string } {
  const colors = new Map<string, { name: string; hex: string | null }>();
  for (const v of p.variants)
    if (!colors.has(v.color)) colors.set(v.color, { name: v.color, hex: v.colorHex });
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    salePrice: p.salePrice,
    images: p.images.map((i) => ({ url: i.url, alt: i.alt })),
    colors: [...colors.values()],
    isNew: Date.now() - p.createdAt.getTime() < NEW_DAYS * 24 * 3600 * 1000,
    soldOut: p.variants.every((v) => v.stock === 0),
  };
}

function buildWhere(f: CatalogFilters): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [visibleProduct];
  if (f.sizes.length || f.colors.length) {
    and.push({
      variants: {
        some: {
          stock: { gt: 0 },
          ...(f.sizes.length && { size: { in: f.sizes as never } }),
          ...(f.colors.length && { color: { in: f.colors, mode: "insensitive" } }),
        },
      },
    });
  }
  if (f.gender) and.push({ category: { gender: { in: [f.gender, "UNISEXE"] } } });
  if (f.categorySlug) {
    and.push({ category: { OR: [{ slug: f.categorySlug }, { parent: { slug: f.categorySlug } }] } });
  }
  if (f.promoOnly) and.push({ salePrice: { not: null } });
  if (f.newOnly) and.push({ createdAt: { gte: new Date(Date.now() - NEW_DAYS * 24 * 3600 * 1000) } });
  if (f.query) {
    and.push({
      OR: [
        { name: { contains: f.query, mode: "insensitive" } },
        { description: { contains: f.query, mode: "insensitive" } },
        { category: { name: { contains: f.query, mode: "insensitive" } } },
        { variants: { some: { color: { contains: f.query, mode: "insensitive" } } } },
      ],
    });
  }
  return { AND: and };
}

/**
 * Recherche paginée. Le tri par prix utilise le prix effectif (promo comprise) :
 * on trie une projection légère (id, prix, date) puis on charge la page.
 */
export async function searchCatalog(f: CatalogFilters) {
  const rows = await prisma.product.findMany({
    where: buildWhere(f),
    select: { id: true, price: true, salePrice: true, createdAt: true },
  });
  const withPrice = rows
    .map((r) => ({
      ...r,
      eff: effectivePrice(r.price, r.salePrice),
      pct: r.salePrice ? (r.price - r.salePrice) / r.price : 0,
    }))
    .filter(
      (r) =>
        (f.minPrice === undefined || r.eff >= f.minPrice) &&
        (f.maxPrice === undefined || r.eff <= f.maxPrice),
    );

  const sorters: Record<
    CatalogFilters["sort"],
    (a: (typeof withPrice)[0], b: (typeof withPrice)[0]) => number
  > = {
    nouveautes: (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    "prix-asc": (a, b) => a.eff - b.eff,
    "prix-desc": (a, b) => b.eff - a.eff,
    remise: (a, b) => b.pct - a.pct || b.createdAt.getTime() - a.createdAt.getTime(),
  };
  withPrice.sort(sorters[f.sort]);

  const total = withPrice.length;
  const pageCount = Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE));
  const page = Math.min(f.page, pageCount);
  const ids = withPrice.slice((page - 1) * CATALOG_PAGE_SIZE, page * CATALOG_PAGE_SIZE).map((r) => r.id);
  const products = await prisma.product.findMany({ where: { id: { in: ids } }, include: cardInclude });
  const byId = new Map(products.map((p) => [p.id, p]));
  return {
    total,
    page,
    pageCount,
    products: ids.flatMap((id) => (byId.has(id) ? [toCard(byId.get(id)!)] : [])),
  };
}

/** Valeurs disponibles pour les filtres (tailles et couleurs en stock dans le périmètre). */
export async function getFacets(scope: { gender?: "HOMME" | "FEMME"; categorySlug?: string }) {
  const variants = await prisma.productVariant.findMany({
    where: {
      stock: { gt: 0 },
      product: {
        ...visibleProduct,
        ...(scope.gender && { category: { gender: { in: [scope.gender, "UNISEXE"] } } }),
        ...(scope.categorySlug && {
          category: { OR: [{ slug: scope.categorySlug }, { parent: { slug: scope.categorySlug } }] },
        }),
      },
    },
    select: { size: true, color: true, colorHex: true },
    distinct: ["size", "color"],
  });
  const ORDER = ["XS", "S", "M", "L", "XL", "XXL"];
  const sizes = ORDER.filter((s) => variants.some((v) => v.size === s));
  const colorMap = new Map<string, string | null>();
  for (const v of variants) if (!colorMap.has(v.color)) colorMap.set(v.color, v.colorHex);
  const colors = [...colorMap.entries()]
    .map(([name, hex]) => ({ name, hex }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return { sizes, colors };
}

export async function getCategoriesForGender(gender: "HOMME" | "FEMME") {
  return prisma.category.findMany({
    where: { gender: { in: [gender, "UNISEXE"] }, parentId: null, products: { some: visibleProduct } },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
}

export async function getProductCards(
  where: Prisma.ProductWhereInput,
  take: number,
  orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: "desc" },
) {
  const products = await prisma.product.findMany({
    where: { AND: [visibleProduct, where] },
    include: cardInclude,
    orderBy,
    take,
  });
  return products.map(toCard);
}

/** Fiche produit publique (null si inexistant, masqué ou archivé). */
export async function getPublicProduct(slug: string) {
  return prisma.product.findFirst({
    where: { slug, active: true, deletedAt: null },
    include: {
      category: { include: { parent: true } },
      images: { orderBy: { position: "asc" } },
      variants: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
  });
}

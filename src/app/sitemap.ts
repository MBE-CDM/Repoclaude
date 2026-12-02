import type { MetadataRoute } from "next";

import { prisma } from "@/lib/prisma";
import { visibleProduct } from "@/features/catalog/queries";
import { categoryPath } from "@/features/catalog/gender-page";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const dynamic = "force-dynamic";

/** Plan du site : pages, catégories et produits visibles (URLs en slug). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories] = await Promise.all([
    prisma.product.findMany({ where: visibleProduct, select: { slug: true, updatedAt: true } }),
    prisma.category.findMany({
      where: { parentId: null, products: { some: visibleProduct } },
      select: { slug: true, gender: true, updatedAt: true },
    }),
  ]);
  const pages = [
    "",
    "/femme",
    "/homme",
    "/nouveautes",
    "/promotions",
    "/aide/livraison",
    "/guide-des-tailles",
    "/politique-de-retour",
    "/cgv",
    "/mentions-legales",
    "/confidentialite",
    "/contact",
  ];
  return [
    ...pages.map((p) => ({
      url: `${SITE}${p}`,
      changeFrequency: "weekly" as const,
      priority: p === "" ? 1 : 0.6,
    })),
    ...categories.flatMap((c) =>
      c.gender === "UNISEXE"
        ? []
        : [
            {
              url: `${SITE}${categoryPath(c.gender === "HOMME" ? "homme" : "femme", c.slug)}`,
              lastModified: c.updatedAt,
              priority: 0.7,
            },
          ],
    ),
    ...products.map((p) => ({ url: `${SITE}/produit/${p.slug}`, lastModified: p.updatedAt, priority: 0.8 })),
  ];
}

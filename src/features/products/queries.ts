import "server-only";
import { type Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { PAGE_SIZE } from "@/components/admin/pagination";

export type AdminProductFilters = {
  q?: string;
  category?: string;
  status?: string; // actif | inactif | archive
  stock?: string; // rupture | faible
  promo?: string; // oui
  page: number;
};

export async function listAdminProducts(f: AdminProductFilters) {
  const where: Prisma.ProductWhereInput = {
    deletedAt: f.status === "archive" ? { not: null } : null,
    ...(f.status === "actif" && { active: true }),
    ...(f.status === "inactif" && { active: false }),
    ...(f.category && { categoryId: f.category }),
    ...(f.promo === "oui" && { salePrice: { not: null } }),
    ...(f.stock === "rupture" && { variants: { every: { stock: 0 } } }),
    ...(f.stock === "faible" && { variants: { some: { stock: { lte: 3 } } } }),
    ...(f.q && {
      OR: [
        { name: { contains: f.q, mode: "insensitive" } },
        { slug: { contains: f.q, mode: "insensitive" } },
        { variants: { some: { sku: { contains: f.q, mode: "insensitive" } } } },
      ],
    }),
  };
  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      include: {
        category: true,
        images: { orderBy: { position: "asc" }, take: 1 },
        variants: { select: { stock: true } },
      },
      orderBy: { updatedAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  return { total, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)), products };
}

export async function getCategoryOptions() {
  const categories = await prisma.category.findMany({
    orderBy: [{ gender: "asc" }, { position: "asc" }, { name: "asc" }],
  });
  const label = { HOMME: "Homme", FEMME: "Femme", UNISEXE: "Unisexe" } as const;
  return categories.map((c) => ({ value: c.id, label: `${label[c.gender]} · ${c.name}` }));
}

export async function getAdminProduct(id: string) {
  return prisma.product.findFirst({
    where: { id, deletedAt: null },
    include: {
      images: { orderBy: { position: "asc" } },
      variants: { orderBy: [{ color: "asc" }, { size: "asc" }] },
    },
  });
}

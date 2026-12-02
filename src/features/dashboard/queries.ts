import "server-only";

import { prisma } from "@/lib/prisma";
import { startOfMonth, startOfToday } from "@/lib/dates";
import { REVENUE_STATUSES } from "@/features/orders/status";

/** Indicateurs du tableau de bord (requêtes en parallèle). */
export async function getDashboardData() {
  const today = startOfToday();
  const month = startOfMonth();
  const paid = { status: { in: REVENUE_STATUSES } };

  const [dayAgg, monthAgg, monthOrders, toShip, pending, outOfStockProducts, lowStock, latest] =
    await Promise.all([
      prisma.order.aggregate({
        where: { ...paid, createdAt: { gte: today } },
        _sum: { total: true },
        _count: true,
      }),
      prisma.order.aggregate({
        where: { ...paid, createdAt: { gte: month } },
        _sum: { total: true },
        _count: true,
      }),
      prisma.order.count({ where: { createdAt: { gte: month } } }),
      prisma.order.count({ where: { status: "PAYEE" } }),
      prisma.order.count({ where: { status: "EN_ATTENTE" } }),
      // Produits actifs dont toutes les variantes sont à 0
      prisma.product.findMany({
        where: { deletedAt: null, active: true, variants: { every: { stock: 0 } } },
        select: { id: true, name: true },
      }),
      prisma.productVariant.findMany({
        where: { stock: { lte: 3 }, product: { deletedAt: null, active: true } },
        include: { product: { select: { id: true, name: true } } },
        orderBy: [{ stock: "asc" }, { product: { name: "asc" } }],
        take: 8,
      }),
      prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
    ]);

  const outOfStockVariants = await prisma.productVariant.count({
    where: { stock: 0, product: { deletedAt: null, active: true } },
  });

  return {
    revenueToday: dayAgg._sum.total ?? 0,
    ordersToday: dayAgg._count,
    revenueMonth: monthAgg._sum.total ?? 0,
    paidOrdersMonth: monthAgg._count,
    ordersMonth: monthOrders,
    averageBasket: monthAgg._count ? Math.round((monthAgg._sum.total ?? 0) / monthAgg._count) : 0,
    toShip,
    pending,
    outOfStockProducts,
    outOfStockVariants,
    lowStock,
    latest,
  };
}

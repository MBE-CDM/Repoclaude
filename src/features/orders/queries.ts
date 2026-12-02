import "server-only";
import { type OrderStatus, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { PAGE_SIZE } from "@/components/admin/pagination";
import { dateInputToInstant } from "@/lib/dates";
import { ORDER_STATUS_LABEL } from "@/features/orders/status";

export type OrderFilters = { q?: string; status?: string; from?: string; to?: string; page?: number };

export function orderWhere(f: OrderFilters): Prisma.OrderWhereInput {
  const status = f.status && f.status in ORDER_STATUS_LABEL ? (f.status as OrderStatus) : undefined;
  const from = f.from ? dateInputToInstant(f.from) : null;
  const to = f.to ? dateInputToInstant(f.to, true) : null;
  return {
    ...(status && { status }),
    ...((from || to) && { createdAt: { ...(from && { gte: from }), ...(to && { lte: to }) } }),
    ...(f.q && {
      OR: [
        { number: { contains: f.q, mode: "insensitive" } },
        { email: { contains: f.q, mode: "insensitive" } },
        { shippingFullName: { contains: f.q, mode: "insensitive" } },
        { phone: { contains: f.q } },
      ],
    }),
  };
}

export async function listOrders(f: OrderFilters & { page: number }) {
  const where = orderWhere(f);
  const [total, orders, sum] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { _count: { select: { items: true } } },
    }),
    prisma.order.aggregate({ where, _sum: { total: true } }),
  ]);
  return {
    total,
    orders,
    sumTotal: sum._sum.total ?? 0,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getOrder(id: string) {
  return prisma.order.findUnique({
    where: { id },
    include: {
      items: { include: { variant: { include: { product: { select: { id: true, deletedAt: true } } } } } },
      payments: { orderBy: { createdAt: "desc" } },
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  });
}

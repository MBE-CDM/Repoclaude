import Link from "next/link";
import { type Prisma } from "@prisma/client";

import { FilterBar } from "@/components/admin/filter-bar";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { PAGE_SIZE, Pagination, parsePage } from "@/components/admin/pagination";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { REVENUE_STATUSES } from "@/features/orders/status";
import { requireStaff } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Clients" };
export const dynamic = "force-dynamic";

type SP = { q?: string; active?: string; page?: string };

export default async function CustomersPage({ searchParams }: { searchParams: SP }) {
  await requireStaff("customers:view");
  const page = parsePage(searchParams.page);
  const q = searchParams.q;
  const where: Prisma.UserWhereInput = {
    role: "CLIENT",
    ...(searchParams.active === "oui" && { active: true }),
    ...(searchParams.active === "non" && { active: false }),
    ...(q && {
      OR: [
        { email: { contains: q, mode: "insensitive" } },
        { firstName: { contains: q, mode: "insensitive" } },
        { lastName: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
      ],
    }),
  };
  const [total, customers] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { addresses: { where: { isDefault: true }, take: 1 }, _count: { select: { orders: true } } },
    }),
  ]);
  const spent = await prisma.order.groupBy({
    by: ["userId"],
    where: { userId: { in: customers.map((c) => c.id) }, status: { in: REVENUE_STATUSES } },
    _sum: { total: true },
  });
  const spentBy = new Map(spent.map((s) => [s.userId, s._sum.total ?? 0]));

  return (
    <>
      <PageHeader
        title="Clients"
        description="Comptes clients inscrits. Les commandes invité sont visibles dans Commandes."
      />
      <Panel>
        <FilterBar
          placeholder="Nom, email, téléphone…"
          filters={[
            {
              name: "active",
              label: "Compte",
              options: [
                { value: "oui", label: "Actifs" },
                { value: "non", label: "Désactivés" },
              ],
            },
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Client</TableHead>
              <TableHead>Téléphone</TableHead>
              <TableHead>Ville</TableHead>
              <TableHead>Commandes</TableHead>
              <TableHead>Total dépensé</TableHead>
              <TableHead>Inscription</TableHead>
              <TableHead>Statut</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/admin/clients/${c.id}`} className="link-underline">
                    {c.firstName} {c.lastName}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{c.email}</span>
                </TableCell>
                <TableCell className="text-muted-foreground">{c.phone ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">{c.addresses[0]?.city ?? "—"}</TableCell>
                <TableCell className="tabular-nums">{c._count.orders}</TableCell>
                <TableCell className="tabular-nums">{formatPrice(spentBy.get(c.id) ?? 0)}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDate(c.createdAt)}
                </TableCell>
                <TableCell>
                  {c.active ? (
                    <Badge variant="success">Actif</Badge>
                  ) : (
                    <Badge variant="muted">Désactivé</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {customers.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                  Aucun client.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <Pagination
          page={page}
          pageCount={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          total={total}
          searchParams={searchParams}
          basePath="/admin/clients"
        />
      </Panel>
    </>
  );
}

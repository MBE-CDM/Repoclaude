import Link from "next/link";
import { Download } from "lucide-react";

import { FilterBar } from "@/components/admin/filter-bar";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Pagination, parsePage } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateRangeFilter } from "@/features/orders/date-range-filter";
import { listOrders } from "@/features/orders/queries";
import { ORDER_STATUS_LABEL } from "@/features/orders/status";
import { OrderStatusBadge } from "@/features/orders/status-badge";
import { requireStaff } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/money";

export const metadata = { title: "Commandes" };
export const dynamic = "force-dynamic";

type SP = { q?: string; status?: string; from?: string; to?: string; page?: string };

export default async function OrdersPage({ searchParams }: { searchParams: SP }) {
  await requireStaff("orders:manage");
  const page = parsePage(searchParams.page);
  const { orders, total, pageCount, sumTotal } = await listOrders({ ...searchParams, page });
  const exportParams = new URLSearchParams(
    Object.entries(searchParams).filter(([k, v]) => v && k !== "page") as [string, string][],
  ).toString();

  return (
    <>
      <PageHeader
        title="Commandes"
        description={`${total} commande(s) · ${formatPrice(sumTotal)} au total pour cette sélection`}
        actions={
          <Button asChild variant="outline">
            <a href={`/api/admin/commandes/export${exportParams ? `?${exportParams}` : ""}`} download>
              <Download /> Exporter CSV
            </a>
          </Button>
        }
      />
      <Panel>
        <FilterBar
          placeholder="N° de commande, email, nom, téléphone…"
          filters={[
            {
              name: "status",
              label: "Statut",
              options: Object.entries(ORDER_STATUS_LABEL).map(([value, label]) => ({ value, label })),
            },
          ]}
        />
        <DateRangeFilter />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Commande</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Livraison</TableHead>
              <TableHead>Articles</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((o) => (
              <TableRow key={o.id}>
                <TableCell>
                  <Link href={`/admin/commandes/${o.id}`} className="link-underline whitespace-nowrap">
                    {o.number}
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDateTime(o.createdAt)}
                </TableCell>
                <TableCell>
                  <span className="block">{o.shippingFullName}</span>
                  <span className="text-xs text-muted-foreground">
                    {o.email}
                    {!o.userId && " · invité"}
                    {o.paymentMethod === "LIVRAISON" && " · à la livraison"}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {o.shippingCity}, {o.shippingCountry}
                </TableCell>
                <TableCell className="tabular-nums">{o._count.items}</TableCell>
                <TableCell>
                  <OrderStatusBadge status={o.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatPrice(o.total)}
                </TableCell>
              </TableRow>
            ))}
            {orders.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                  Aucune commande ne correspond à ces critères.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <Pagination
          page={page}
          pageCount={pageCount}
          total={total}
          searchParams={searchParams}
          basePath="/admin/commandes"
        />
      </Panel>
    </>
  );
}

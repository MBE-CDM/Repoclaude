import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CustomerActiveButton } from "@/features/customers/customer-active-button";
import { REVENUE_STATUSES } from "@/features/orders/status";
import { OrderStatusBadge } from "@/features/orders/status-badge";
import { requireStaff } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Client" };
export const dynamic = "force-dynamic";

export default async function CustomerDetailPage({ params }: { params: { id: string } }) {
  const staff = await requireStaff("customers:view");
  const customer = await prisma.user.findFirst({
    where: { id: params.id, role: "CLIENT" },
    include: {
      addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      orders: { orderBy: { createdAt: "desc" }, include: { _count: { select: { items: true } } } },
    },
  });
  if (!customer) notFound();
  const paid = customer.orders.filter((o) => REVENUE_STATUSES.includes(o.status));
  const spent = paid.reduce((s, o) => s + o.total, 0);
  const name = `${customer.firstName} ${customer.lastName}`;

  return (
    <>
      <PageHeader
        title={name}
        back={{ href: "/admin/clients", label: "Clients" }}
        description={`Client depuis le ${formatDate(customer.createdAt)}`}
        actions={
          <div className="flex items-center gap-3">
            {customer.active ? (
              <Badge variant="success">Actif</Badge>
            ) : (
              <Badge variant="muted">Désactivé</Badge>
            )}
            {can(staff.role, "customers:manage") && (
              <CustomerActiveButton id={customer.id} active={customer.active} name={name} />
            )}
          </div>
        }
      />
      <div className="mb-6 grid gap-px bg-foreground/10 sm:grid-cols-3">
        {[
          ["Commandes", String(customer.orders.length)],
          ["Total dépensé", formatPrice(spent)],
          ["Panier moyen", formatPrice(paid.length ? Math.round(spent / paid.length) : 0)],
        ].map(([label, value]) => (
          <div key={label} className="bg-card p-5">
            <p className="eyebrow text-muted-foreground">{label}</p>
            <p className="font-text-2xl mt-2 font-normal tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Panel title="Historique des commandes">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Commande</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Articles</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {customer.orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    {can(staff.role, "orders:manage") ? (
                      <Link href={`/admin/commandes/${o.id}`} className="link-underline">
                        {o.number}
                      </Link>
                    ) : (
                      o.number
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(o.createdAt)}
                  </TableCell>
                  <TableCell className="tabular-nums">{o._count.items}</TableCell>
                  <TableCell>
                    <OrderStatusBadge status={o.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatPrice(o.total)}</TableCell>
                </TableRow>
              ))}
              {customer.orders.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    Aucune commande.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Panel>
        <div className="space-y-6">
          <Panel title="Coordonnées">
            <div className="space-y-1 text-sm">
              <a href={`mailto:${customer.email}`} className="link-underline">
                {customer.email}
              </a>
              <p>{customer.phone ?? "Pas de téléphone"}</p>
            </div>
          </Panel>
          <Panel title="Adresses">
            <ul className="space-y-4 text-sm">
              {customer.addresses.map((a) => (
                <li key={a.id}>
                  <p className="eyebrow mb-1 text-muted-foreground">
                    {a.label ?? "Adresse"} {a.isDefault && "· par défaut"}
                  </p>
                  <p>{a.fullName}</p>
                  <p>{a.line1}</p>
                  {a.line2 && <p>{a.line2}</p>}
                  <p>
                    {a.postalCode} {a.city}, {a.country}
                  </p>
                </li>
              ))}
              {customer.addresses.length === 0 && (
                <li className="text-muted-foreground">Aucune adresse enregistrée.</li>
              )}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}

import Link from "next/link";

import { PageHeader, Panel } from "@/components/admin/page-header";
import { Alert } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { authErrorMessage } from "@/features/auth/messages";
import { getDashboardData } from "@/features/dashboard/queries";
import { OrderStatusBadge } from "@/features/orders/status-badge";
import { requireStaff } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

function Kpi({
  label,
  value,
  sub,
  href,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  href?: string;
  tone?: "alert";
}) {
  const body = (
    <div className={cn("h-full bg-card p-5 transition-colors md:p-6", href && "hover:bg-secondary/60")}>
      <p className="eyebrow text-muted-foreground">{label}</p>
      <p
        className={cn(
          "font-text-2xl mt-3 break-words font-normal tabular-nums 2xl:text-4xl",
          tone === "alert" && "text-accent",
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-2 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default async function AdminDashboardPage({ searchParams }: { searchParams: { error?: string } }) {
  const user = await requireStaff("dashboard:view");
  const error = authErrorMessage(searchParams.error);
  const d = await getDashboardData();

  return (
    <div className="space-y-6">
      {error && <Alert variant="error">{error}</Alert>}
      <PageHeader title={`Bonjour ${user.firstName}`} description={formatDate(new Date())} />

      <div className="grid gap-px bg-foreground/10 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Chiffre d'affaires du jour"
          value={formatPrice(d.revenueToday)}
          sub={`${d.ordersToday} commande(s) payée(s)`}
        />
        <Kpi
          label="Chiffre d'affaires du mois"
          value={formatPrice(d.revenueMonth)}
          sub={`Panier moyen ${formatPrice(d.averageBasket)}`}
        />
        <Kpi
          label="Commandes du mois"
          value={String(d.ordersMonth)}
          sub={`${d.toShip} à expédier · ${d.pending} en attente de paiement`}
          href="/admin/commandes?status=PAYEE"
        />
        <Kpi
          label="Produits en rupture"
          value={String(d.outOfStockProducts.length)}
          sub={
            d.outOfStockProducts.length
              ? `${d.outOfStockProducts
                  .slice(0, 2)
                  .map((p) => p.name)
                  .join(
                    ", ",
                  )}${d.outOfStockProducts.length > 2 ? "…" : ""} · ${d.outOfStockVariants} variante(s) à 0`
              : `${d.outOfStockVariants} variante(s) à 0 en stock`
          }
          href="/admin/produits?stock=rupture"
          tone={d.outOfStockProducts.length ? "alert" : undefined}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Panel
          title="Dernières commandes"
          actions={
            <Link href="/admin/commandes" className="eyebrow link-underline">
              Tout voir
            </Link>
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Commande</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.latest.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/admin/commandes/${o.id}`} className="link-underline font-normal">
                      {o.number}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-48 truncate">{o.shippingFullName}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(o.createdAt)}
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={o.status} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatPrice(o.total)}
                  </TableCell>
                </TableRow>
              ))}
              {d.latest.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    Aucune commande pour le moment.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Panel>

        <Panel title="Stock faible (≤ 3)">
          <ul className="divide-y divide-foreground/10 text-sm">
            {d.lowStock.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/admin/produits/${v.product.id}`} className="min-w-0 hover:underline">
                  <span className="block truncate">{v.product.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {v.color} · {v.size}
                  </span>
                </Link>
                <span className={cn("tabular-nums", v.stock === 0 ? "text-accent" : "text-muted-foreground")}>
                  {v.stock === 0 ? "Rupture" : v.stock}
                </span>
              </li>
            ))}
            {d.lowStock.length === 0 && (
              <li className="py-6 text-center text-muted-foreground">Tout est en stock.</li>
            )}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

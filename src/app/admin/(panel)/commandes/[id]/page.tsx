import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OrderStatusControl } from "@/features/orders/order-status-control";
import { getOrder } from "@/features/orders/queries";
import { OrderStatusBadge } from "@/features/orders/status-badge";
import { PAYMENT_METHOD_LABEL } from "@/features/orders/status";
import { requireStaff } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates";
import { formatPrice, vatFromTTC } from "@/lib/money";

export const metadata = { title: "Commande" };
export const dynamic = "force-dynamic";

const PAYMENT_LABEL = {
  EN_ATTENTE: "En attente",
  REUSSI: "Réussi",
  ECHOUE: "Échoué",
  REMBOURSE: "Remboursé",
} as const;

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex justify-between py-1.5 ${strong ? "border-t border-foreground/15 pt-3 text-base" : "text-sm"}`}
    >
      <span className={strong ? "" : "text-muted-foreground"}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export default async function OrderDetailPage({ params }: { params: { id: string } }) {
  await requireStaff("orders:manage");
  const order = await getOrder(params.id);
  if (!order) notFound();

  return (
    <>
      <PageHeader
        title={order.number}
        back={{ href: "/admin/commandes", label: "Commandes" }}
        description={`Passée le ${formatDateTime(order.createdAt)}${order.paidAt ? ` · payée le ${formatDateTime(order.paidAt)}` : ""}`}
        actions={<OrderStatusBadge status={order.status} />}
      />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel title="Articles">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produit</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead className="text-right">Prix unitaire</TableHead>
                  <TableHead className="text-right">Qté</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((it) => (
                  <TableRow key={it.id}>
                    <TableCell>
                      {it.variant.product.deletedAt ? (
                        it.productName
                      ) : (
                        <Link href={`/admin/produits/${it.variant.product.id}`} className="link-underline">
                          {it.productName}
                        </Link>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        {it.color} · {it.size}
                      </span>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{it.sku}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPrice(it.unitPrice)}</TableCell>
                    <TableCell className="text-right tabular-nums">{it.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatPrice(it.unitPrice * it.quantity)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="ml-auto mt-4 max-w-xs">
              <Row label="Sous-total" value={formatPrice(order.subtotal)} />
              {order.discount > 0 && (
                <Row
                  label={`Remise${order.promoCode ? ` (${order.promoCode})` : ""}`}
                  value={`-${formatPrice(order.discount)}`}
                />
              )}
              <Row label="Livraison" value={order.shippingFee ? formatPrice(order.shippingFee) : "Offerte"} />
              <Row label="Total TTC" value={formatPrice(order.total)} strong />
              <p className="pt-1 text-right text-xs text-muted-foreground">
                dont TVA 20 % : {formatPrice(vatFromTTC(order.total))}
              </p>
            </div>
          </Panel>

          <Panel title="Paiements">
            {order.payments.length ? (
              <ul className="divide-y divide-foreground/10 text-sm">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span>
                      {p.gateway} · <span className="font-mono text-xs">{p.transactionId ?? "—"}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDateTime(p.createdAt)}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <Badge
                        variant={
                          p.status === "REUSSI" ? "success" : p.status === "ECHOUE" ? "danger" : "muted"
                        }
                      >
                        {PAYMENT_LABEL[p.status]}
                      </Badge>
                      <span className="tabular-nums">{formatPrice(p.amount)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Aucun paiement enregistré.</p>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Statut">
            <div className="mb-5 space-y-1 text-sm">
              <p>
                Paiement :{" "}
                <strong className="font-medium">{PAYMENT_METHOD_LABEL[order.paymentMethod]}</strong>
              </p>
              {order.giftPackaging && <p className="text-accent">🎁 Packaging spécial demandé</p>}
            </div>
            <OrderStatusControl
              orderId={order.id}
              status={order.status}
              note={order.adminNote ?? ""}
              method={order.paymentMethod}
            />
          </Panel>
          <Panel title="Client">
            <div className="space-y-1 text-sm">
              {order.user ? (
                <Link href={`/admin/clients/${order.user.id}`} className="link-underline">
                  {order.user.firstName} {order.user.lastName}
                </Link>
              ) : (
                <Badge variant="muted">Commande invité</Badge>
              )}
              <p>
                <a href={`mailto:${order.email}`} className="link-underline">
                  {order.email}
                </a>
              </p>
              {order.phone && <p>{order.phone}</p>}
            </div>
          </Panel>
          <Panel title="Adresse de livraison">
            <address className="space-y-0.5 text-sm not-italic">
              <p>{order.shippingFullName}</p>
              <p>{order.shippingLine1}</p>
              {order.shippingLine2 && <p>{order.shippingLine2}</p>}
              <p>
                {order.shippingPostalCode} {order.shippingCity}
              </p>
              <p>
                {new Intl.DisplayNames(["fr"], { type: "region" }).of(order.shippingCountry) ??
                  order.shippingCountry}
              </p>
            </address>
          </Panel>
        </div>
      </div>
    </>
  );
}

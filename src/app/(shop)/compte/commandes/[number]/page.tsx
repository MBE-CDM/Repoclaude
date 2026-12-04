import Link from "next/link";
import { sizeLabel } from "@/lib/sizes";
import { notFound } from "next/navigation";

import { OrderTimeline } from "@/features/account/order-timeline";
import { countryName } from "@/features/checkout/countries";
import { OrderStatusBadge } from "@/features/orders/status-badge";
import { requireUser } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates";
import { formatPrice, vatFromTTC } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Détail et suivi d'une commande — uniquement celles du client connecté. */
export default async function AccountOrderPage({ params }: { params: { number: string } }) {
  const user = await requireUser("/compte");
  const order = await prisma.order.findFirst({
    where: { number: params.number, userId: user.id },
    include: {
      items: {
        include: {
          variant: { include: { product: { select: { slug: true, active: true, deletedAt: true } } } },
        },
      },
    },
  });
  if (!order) notFound();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/compte" className="eyebrow text-muted-foreground hover:text-foreground">
            ← Mes commandes
          </Link>
          <h2 className="mt-3 font-mono text-lg">{order.number}</h2>
          <p className="text-xs text-muted-foreground">Passée le {formatDateTime(order.createdAt)}</p>
        </div>
        {order.paymentMethod === "LIVRAISON" && order.status === "EN_ATTENTE" ? (
          <span className="text-sm">Confirmée · paiement à la livraison</span>
        ) : (
          <OrderStatusBadge status={order.status} />
        )}
      </div>
      <OrderTimeline status={order.status} method={order.paymentMethod} />
      <div className="grid gap-8 md:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <h3 className="eyebrow">Articles</h3>
          <ul className="divide-y divide-foreground/10 text-sm">
            {order.items.map((i) => {
              const p = i.variant.product;
              return (
                <li key={i.id} className="flex justify-between gap-4 py-3">
                  <span>
                    {p.active && !p.deletedAt ? (
                      <Link href={`/produit/${p.slug}`} className="link-underline">
                        {i.productName}
                      </Link>
                    ) : (
                      i.productName
                    )}
                    <span className="block text-xs text-muted-foreground">
                      {i.color} · {sizeLabel(i.size)} · x{i.quantity} · {formatPrice(i.unitPrice)}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatPrice(i.unitPrice * i.quantity)}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="space-y-6 bg-card p-6 text-sm">
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sous-total</span>
              <span className="tabular-nums">{formatPrice(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-accent">
                <span>Remise {order.promoCode}</span>
                <span className="tabular-nums">-{formatPrice(order.discount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Livraison</span>
              <span className="tabular-nums">
                {order.shippingFee ? formatPrice(order.shippingFee) : "Offerte"}
              </span>
            </div>
            <div className="flex justify-between border-t border-foreground/15 pt-3">
              <span className="eyebrow">Total TTC</span>
              <span className="tabular-nums">{formatPrice(order.total)}</span>
            </div>
            <p className="text-right text-xs text-muted-foreground">
              dont TVA : {formatPrice(vatFromTTC(order.total))}
            </p>
          </div>
          <div>
            <h3 className="eyebrow mb-2">Livraison</h3>
            <address className="not-italic text-muted-foreground">
              {order.shippingFullName}
              <br />
              {order.shippingLine1}
              <br />
              {order.shippingLine2 && (
                <>
                  {order.shippingLine2}
                  <br />
                </>
              )}
              {order.shippingPostalCode} {order.shippingCity}
              <br />
              {countryName(order.shippingCountry)}
            </address>
          </div>
          <p className="text-xs text-muted-foreground">
            Une question ?{" "}
            <Link href="/contact" className="underline underline-offset-4">
              Contactez-nous
            </Link>{" "}
            en indiquant le numéro de commande.
          </p>
        </div>
      </div>
    </div>
  );
}

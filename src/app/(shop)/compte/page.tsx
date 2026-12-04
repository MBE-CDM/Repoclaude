import Link from "next/link";

import { Button } from "@/components/ui/button";
import { OrderStatusBadge } from "@/features/orders/status-badge";
import { requireUser } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Historique des commandes du client (les tentatives non payées sont masquées). */
export default async function AccountOrdersPage() {
  const user = await requireUser("/compte");
  const orders = await prisma.order.findMany({
    where: { userId: user.id, NOT: { status: "EN_ATTENTE", paymentMethod: "CARTE" } },
    orderBy: { createdAt: "desc" },
    include: { items: true },
  });

  if (!orders.length) {
    return (
      <div className="space-y-6 py-12 text-center">
        <p className="text-2xl font-normal">Aucune commande pour le moment</p>
        <Button asChild variant="outline">
          <Link href="/nouveautes">Découvrir les nouveautés</Link>
        </Button>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-foreground/10">
      {orders.map((o) => (
        <li key={o.id}>
          <Link
            href={`/compte/commandes/${o.number}`}
            className="flex flex-wrap items-center justify-between gap-4 py-5 hover:bg-card/60"
          >
            <div className="space-y-1">
              <p className="font-mono text-sm">{o.number}</p>
              <p className="text-xs text-muted-foreground">
                {formatDate(o.createdAt)} · {o.items.reduce((s, i) => s + i.quantity, 0)} article(s)
              </p>
            </div>
            <div className="flex items-center gap-4">
              <OrderStatusBadge status={o.status} />
              <span className="tabular-nums">{formatPrice(o.total)}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

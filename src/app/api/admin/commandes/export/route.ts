import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { can } from "@/lib/auth/permissions";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/dates";
import { orderWhere } from "@/features/orders/queries";
import { ORDER_STATUS_LABEL } from "@/features/orders/status";

/**
 * Export CSV des commandes (mêmes filtres que la liste).
 * Format compatible Excel FR : séparateur « ; », BOM UTF-8, décimales à virgule.
 * Requête en lecture seule (GET) protégée par la session et la permission.
 */
export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Neutralise l'injection de formules dans Excel (=, +, -, @)
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const money = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user || !can(session.user.role, "orders:manage")) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  const p = new URL(request.url).searchParams;
  const orders = await prisma.order.findMany({
    where: orderWhere({
      q: p.get("q") ?? undefined,
      status: p.get("status") ?? undefined,
      from: p.get("from") ?? undefined,
      to: p.get("to") ?? undefined,
    }),
    orderBy: { createdAt: "desc" },
    include: { items: true },
    take: 10_000,
  });

  const header = [
    "Numéro",
    "Date",
    "Statut",
    "Client",
    "Email",
    "Téléphone",
    "Type",
    "Adresse",
    "Code postal",
    "Ville",
    "Pays",
    "Articles",
    "Quantité",
    "Sous-total",
    "Remise",
    "Code promo",
    "Livraison",
    "Total TTC",
  ];
  const rows = orders.map((o) => [
    o.number,
    formatDateTime(o.createdAt),
    ORDER_STATUS_LABEL[o.status],
    o.shippingFullName,
    o.email,
    o.phone,
    o.userId ? "Compte" : "Invité",
    [o.shippingLine1, o.shippingLine2].filter(Boolean).join(", "),
    o.shippingPostalCode,
    o.shippingCity,
    o.shippingCountry,
    o.items.map((i) => `${i.productName} (${i.color} ${i.size}) x${i.quantity}`).join(" | "),
    o.items.reduce((s, i) => s + i.quantity, 0),
    money(o.subtotal),
    money(o.discount),
    o.promoCode,
    money(o.shippingFee),
    money(o.total),
  ]);

  const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="commandes-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

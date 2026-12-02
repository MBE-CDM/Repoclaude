import "server-only";
import { notFound } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { verifyOrderToken } from "@/features/checkout/token";

/** Charge une commande à partir du numéro + jeton signé de l'URL (sinon 404). */
export async function getOrderFromLink(n?: string, t?: string) {
  if (!n || !verifyOrderToken(n, t)) notFound();
  const order = await prisma.order.findUnique({ where: { number: n }, include: { items: true } });
  if (!order) notFound();
  return order;
}

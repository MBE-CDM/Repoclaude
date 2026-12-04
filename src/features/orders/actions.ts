"use server";

import { revalidatePath } from "next/cache";
import { type OrderStatus } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth/guards";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { ORDER_STATUS_LABEL, transitionsFor } from "@/features/orders/status";

const schema = z.object({
  orderId: z.string().min(1),
  status: z.enum(["EN_ATTENTE", "PAYEE", "EXPEDIEE", "LIVREE", "ANNULEE", "REMBOURSEE"]),
  note: z.string().trim().max(500).optional(),
});

/**
 * Changement de statut depuis le back-office.
 *  - Seules les transitions de ORDER_TRANSITIONS sont permises.
 *  - Paiement manuel (EN_ATTENTE → PAYEE) : décrément du stock, une seule fois.
 *  - Annulation / remboursement d'une commande dont le stock a été décrémenté :
 *    remise en stock, une seule fois (marqueur restockedAt).
 * Tout se fait dans une transaction, avec des mises à jour conditionnelles
 * (updateMany sur l'ancien statut) pour éviter les doubles traitements.
 * Le remboursement bancaire lui-même se fait dans l'espace marchand CMI.
 */
export async function updateOrderStatusAction(input: z.input<typeof schema>): Promise<ActionResult> {
  await requireStaff("orders:manage");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail("Requête invalide.");
  const { orderId, status, note } = parsed.data;

  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return fail("Commande introuvable.");
  if (!transitionsFor(order.status, order.paymentMethod).includes(status)) {
    return fail(
      `Passage de « ${ORDER_STATUS_LABEL[order.status]} » à « ${ORDER_STATUS_LABEL[status]} » non autorisé.`,
    );
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const moved = await tx.order.updateMany({
      where: { id: orderId, status: order.status },
      data: {
        status: status as OrderStatus,
        ...(note !== undefined && { adminNote: note || null }),
        ...(status === "PAYEE" && !order.paidAt && { paidAt: now }),
        // Paiement à la livraison : encaissé à la remise du colis
        ...(status === "LIVREE" && order.paymentMethod === "LIVRAISON" && !order.paidAt && { paidAt: now }),
      },
    });
    if (moved.count === 0) return "conflict" as const;

    if (status === "PAYEE") {
      const marked = await tx.order.updateMany({
        where: { id: orderId, stockDecrementedAt: null },
        data: { stockDecrementedAt: now },
      });
      if (marked.count) {
        for (const it of order.items) {
          await tx.productVariant.update({
            where: { id: it.variantId },
            data: { stock: { decrement: it.quantity } },
          });
        }
      }
    }

    if (status === "ANNULEE" || status === "REMBOURSEE") {
      const marked = await tx.order.updateMany({
        where: { id: orderId, stockDecrementedAt: { not: null }, restockedAt: null },
        data: { restockedAt: now },
      });
      if (marked.count) {
        for (const it of order.items) {
          await tx.productVariant.update({
            where: { id: it.variantId },
            data: { stock: { increment: it.quantity } },
          });
        }
        return "restocked" as const;
      }
    }
    return "ok" as const;
  });

  if (result === "conflict") return fail("La commande a été modifiée entre-temps. Rechargez la page.");
  revalidatePath(`/admin/commandes/${orderId}`);
  revalidatePath("/admin/commandes");
  revalidatePath("/admin");
  return ok(
    `Commande ${order.number} : ${ORDER_STATUS_LABEL[status]}.` +
      (result === "restocked" ? " Articles remis en stock." : "") +
      (status === "REMBOURSEE" ? " Pensez à effectuer le remboursement dans l'espace marchand CMI." : ""),
  );
}

export async function saveOrderNoteAction(orderId: string, note: string): Promise<ActionResult> {
  await requireStaff("orders:manage");
  const value = String(note ?? "")
    .trim()
    .slice(0, 500);
  await prisma.order.update({ where: { id: orderId }, data: { adminNote: value || null } });
  revalidatePath(`/admin/commandes/${orderId}`);
  return ok("Note enregistrée.");
}

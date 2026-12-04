import "server-only";
import type { Order, OrderItem } from "@prisma/client";

import { sendEmail } from "@/lib/email/mailer";
import { emailButton, emailLayout, escapeHtml } from "@/lib/email/layout";
import { formatPrice } from "@/lib/money";
import { countryName } from "@/features/checkout/countries";
import { orderToken } from "@/features/checkout/token";
import { siteUrl } from "@/features/payment";

type FullOrder = Order & { items: OrderItem[] };

function itemsTable(order: FullOrder) {
  const rows = order.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0">${escapeHtml(i.productName)}<br><span style="color:#726658;font-size:12px">${escapeHtml(i.color)} · ${i.size} · x${i.quantity}</span></td><td style="padding:6px 0;text-align:right">${formatPrice(i.unitPrice * i.quantity)}</td></tr>`,
    )
    .join("");
  const line = (l: string, v: string, b = false) =>
    `<tr><td style="padding:4px 0;${b ? "font-weight:bold" : "color:#726658"}">${l}</td><td style="padding:4px 0;text-align:right;${b ? "font-weight:bold" : ""}">${v}</td></tr>`;
  return `<table width="100%" style="border-collapse:collapse;font-size:14px">${rows}
  <tr><td colspan="2" style="border-top:1px solid #eee;padding-top:8px"></td></tr>
  ${line("Sous-total", formatPrice(order.subtotal))}
  ${order.discount ? line(`Remise${order.promoCode ? ` (${escapeHtml(order.promoCode)})` : ""}`, `-${formatPrice(order.discount)}`) : ""}
  ${line("Livraison", order.shippingFee ? formatPrice(order.shippingFee) : "Offerte")}
  ${line("Total TTC", formatPrice(order.total), true)}</table>`;
}

/** Email de confirmation au client + notification à l'équipe (après paiement). */
export async function sendOrderPaidEmails(order: FullOrder) {
  const address = [
    order.shippingFullName,
    order.shippingLine1,
    order.shippingLine2,
    `${order.shippingPostalCode} ${order.shippingCity}`,
    countryName(order.shippingCountry),
  ]
    .filter(Boolean)
    .map((l) => escapeHtml(String(l)))
    .join("<br>");
  const link = `${siteUrl()}/commande/confirmation?n=${encodeURIComponent(order.number)}&t=${orderToken(order.number)}`;

  await sendEmail({
    to: order.email,
    subject: `Confirmation de votre commande ${order.number}`,
    text: `Merci pour votre commande ${order.number} d'un montant de ${formatPrice(order.total)}${order.paymentMethod === "LIVRAISON" ? " (paiement à la livraison)" : ""}. Nous la préparons et vous informerons de son expédition.\nSuivi : ${link}`,
    html: emailLayout(
      "Merci pour votre commande",
      `<p>${order.paymentMethod === "LIVRAISON" ? "Votre commande est confirmée : vous paierez en espèces au livreur, à la réception." : "Votre paiement a bien été accepté."} Commande <strong>${order.number}</strong>.${order.giftPackaging ? " Packaging spécial demandé." : ""}</p>
       ${itemsTable(order)}
       <p style="margin-top:24px"><strong>Livraison</strong><br>${address}</p>
       ${emailButton(link, "Voir ma commande")}`,
    ),
  });

  const admin = process.env.ADMIN_NOTIFICATION_EMAIL;
  if (admin) {
    await sendEmail({
      to: admin,
      subject: `Nouvelle commande ${order.paymentMethod === "LIVRAISON" ? "(paiement à la livraison)" : "payée"} : ${order.number} (${formatPrice(order.total)})`,
      text: `Commande ${order.number} payée par ${order.email}. Total ${formatPrice(order.total)}.`,
      html: emailLayout(
        `Nouvelle commande ${order.number}`,
        `<p>Client : ${escapeHtml(order.email)}${order.phone ? ` · ${escapeHtml(order.phone)}` : ""}</p>${itemsTable(order)}<p>${address}</p>
         ${emailButton(`${siteUrl()}/admin/commandes/${order.id}`, "Ouvrir dans le back-office")}`,
      ),
    });
  }
}

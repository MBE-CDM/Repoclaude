import Link from "next/link";
import { sizeLabel } from "@/lib/sizes";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { getOrderFromLink } from "@/features/checkout/order-access";
import { StatusRefresher } from "@/features/checkout/status-refresher";
import { countryName } from "@/features/checkout/countries";
import { formatPrice } from "@/lib/money";

export const metadata = { title: "Commande confirmée", robots: { index: false } };
export const dynamic = "force-dynamic";

type Props = { searchParams: { n?: string; t?: string } };

/** Page de succès : le statut affiché est celui de la base (mis à jour par le callback). */
export default async function ConfirmationPage({ searchParams }: Props) {
  const order = await getOrderFromLink(searchParams.n, searchParams.t);
  if (order.status === "ANNULEE") redirect(`/commande/echec?n=${order.number}&t=${searchParams.t}`);
  const cod = order.paymentMethod === "LIVRAISON";
  const pending = order.status === "EN_ATTENTE" && !cod;

  return (
    <div className="container max-w-2xl space-y-10 py-16 md:py-24">
      {pending && <StatusRefresher />}
      <div className="space-y-4 text-center">
        <p className="eyebrow text-muted-foreground">
          {pending ? "Paiement en cours de confirmation" : "Commande confirmée"}
        </p>
        <h1 className="text-3xl font-normal md:text-[2.5rem]">{pending ? <>Un instant…</> : <>Merci !</>}</h1>
        <p className="text-sm text-muted-foreground">
          {pending
            ? "Nous attendons la confirmation de votre banque. Cette page se met à jour automatiquement."
            : cod
              ? `Votre commande ${order.number} est confirmée. Vous paierez ${""}en espèces au livreur, à la réception. Un email de confirmation a été envoyé à ${order.email}.`
              : `Votre commande ${order.number} est payée. Un email de confirmation a été envoyé à ${order.email}.`}
        </p>
        <p className="eyebrow">
          N° de commande{" "}
          <span className="font-mono tracking-normal" data-testid="order-number">
            {order.number}
          </span>
        </p>
      </div>
      <div className="space-y-4 bg-card p-6 text-sm md:p-8">
        {order.items.map((i) => (
          <div key={i.id} className="flex justify-between gap-4">
            <span>
              {i.productName}{" "}
              <span className="text-muted-foreground">
                · {i.color} · {sizeLabel(i.size)} · x{i.quantity}
              </span>
            </span>
            <span className="tabular-nums">{formatPrice(i.unitPrice * i.quantity)}</span>
          </div>
        ))}
        <div className="flex justify-between border-t border-foreground/15 pt-4">
          <span className="eyebrow">{cod ? "À payer à la livraison" : "Total payé"}</span>
          <span className="text-2xl font-semibold tabular-nums">{formatPrice(order.total)}</span>
        </div>
        <p className="text-muted-foreground">
          Livraison : {order.shippingFullName}, {order.shippingLine1}, {order.shippingPostalCode}{" "}
          {order.shippingCity}, {countryName(order.shippingCountry)}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">Continuer mes achats</Link>
        </Button>
        {order.userId && (
          <Button asChild variant="outline">
            <Link href="/compte">Suivre mes commandes</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

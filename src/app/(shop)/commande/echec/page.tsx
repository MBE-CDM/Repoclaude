import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { getOrderFromLink } from "@/features/checkout/order-access";
import { RetryPaymentButton } from "@/features/checkout/retry-button";
import { cmiStoreType } from "@/features/payment";
import { formatPrice } from "@/lib/money";

export const metadata = { title: "Paiement non abouti", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Page d'échec : bouton « Réessayer » tant que la commande est en attente. */
export default async function FailurePage({ searchParams }: { searchParams: { n?: string; t?: string } }) {
  const order = await getOrderFromLink(searchParams.n, searchParams.t);
  if (order.status === "PAYEE") redirect(`/commande/confirmation?n=${order.number}&t=${searchParams.t}`);
  const canRetry = order.status === "EN_ATTENTE";

  return (
    <div className="container max-w-xl space-y-8 py-16 text-center md:py-24">
      <p className="eyebrow text-accent">Paiement non abouti</p>
      <h1 className="text-3xl font-normal md:text-[2.5rem]">Le paiement n&apos;a pas été validé</h1>
      <p className="text-sm text-muted-foreground">
        {canRetry
          ? `Votre banque a refusé ou interrompu le paiement de ${formatPrice(order.total)}. Aucun montant n'a été débité. Vous pouvez réessayer, éventuellement avec une autre carte.`
          : "Cette commande a été annulée (article devenu indisponible). Aucun montant n'a été débité."}
      </p>
      <p className="eyebrow">Commande {order.number}</p>
      <div className="flex flex-col items-center gap-3">
        {canRetry && (
          <RetryPaymentButton
            number={order.number}
            token={searchParams.t!}
            label={`Réessayer · ${formatPrice(order.total)}`}
            cardForm={cmiStoreType() === "3D_PAY"}
          />
        )}
        <Button asChild variant="outline" size="lg" className="w-full max-w-md">
          <Link href="/panier">Retour au panier</Link>
        </Button>
      </div>
    </div>
  );
}

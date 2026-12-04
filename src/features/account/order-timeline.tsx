import type { OrderStatus, PaymentMethod } from "@prisma/client";

import { cn } from "@/lib/utils";

const STEPS: { status: OrderStatus; label: string; hint: string }[] = [
  { status: "PAYEE", label: "Payée", hint: "Paiement accepté" },
  { status: "EXPEDIEE", label: "Expédiée", hint: "Remise au transporteur" },
  { status: "LIVREE", label: "Livrée", hint: "Bonne réception !" },
];

/** Suivi visuel de la commande (Payée → Expédiée → Livrée). */
export function OrderTimeline({ status, method = "CARTE" }: { status: OrderStatus; method?: PaymentMethod }) {
  const cod = method === "LIVRAISON";
  const steps = cod
    ? [
        { status: "EN_ATTENTE" as OrderStatus, label: "Confirmée", hint: "Paiement à la livraison" },
        ...STEPS.slice(1),
      ]
    : STEPS;
  if (status === "ANNULEE" || status === "REMBOURSEE" || (status === "EN_ATTENTE" && !cod)) {
    const text = {
      ANNULEE: "Cette commande a été annulée. Aucun montant n'a été débité ou il a été remboursé.",
      REMBOURSEE:
        "Cette commande a été remboursée. Le délai de crédit dépend de votre banque (quelques jours).",
      EN_ATTENTE: "Paiement non finalisé : cette commande n'a pas été payée.",
    }[status];
    return <p className="bg-secondary/60 px-4 py-3 text-sm">{text}</p>;
  }
  const reached = steps.findIndex((s) => s.status === status);
  return (
    <ol className="grid grid-cols-3" aria-label="Suivi de la commande">
      {steps.map((s, i) => {
        const done = i <= reached;
        return (
          <li key={s.status} className="space-y-2" aria-current={i === reached ? "step" : undefined}>
            <div className="flex items-center">
              <span
                className={cn(
                  "size-2.5 shrink-0 rounded-full",
                  done ? "bg-foreground" : "border border-foreground/30",
                )}
              />
              {i < steps.length - 1 && (
                <span className={cn("h-px flex-1", i < reached ? "bg-foreground" : "bg-foreground/20")} />
              )}
            </div>
            <p className={cn("eyebrow", !done && "text-muted-foreground")}>{s.label}</p>
            <p className="hidden text-xs text-muted-foreground sm:block">{s.hint}</p>
          </li>
        );
      })}
    </ol>
  );
}

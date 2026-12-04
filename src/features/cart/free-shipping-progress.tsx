import { formatPrice } from "@/lib/money";

/** Progression vers la livraison offerte (par nombre d'articles, ou par montant). */
export function FreeShippingProgress({
  subtotal,
  remaining,
  threshold,
  remainingItems = 0,
  minItems = 0,
  count = 0,
}: {
  subtotal: number;
  remaining: number;
  threshold: number;
  remainingItems?: number;
  minItems?: number;
  count?: number;
}) {
  if (subtotal === 0 || (threshold <= 0 && minItems <= 0)) return null;
  const free = remaining === 0 && remainingItems === 0;
  const pct = free
    ? 100
    : minItems > 0
      ? Math.min(100, Math.round((count / minItems) * 100))
      : Math.min(100, Math.round(((threshold - remaining) / threshold) * 100));
  return (
    <div className="space-y-2">
      <p className="text-sm">
        {free ? (
          <>🚚 Livraison offerte</>
        ) : minItems > 0 ? (
          <>
            Plus que{" "}
            <strong className="font-semibold tabular-nums">
              {remainingItems} article{remainingItems > 1 ? "s" : ""}
            </strong>{" "}
            pour la livraison offerte
          </>
        ) : (
          <>
            Plus que <strong className="font-semibold tabular-nums">{formatPrice(remaining)}</strong> pour la
            livraison offerte
          </>
        )}
      </p>
      <div className="h-1 w-full rounded-full bg-foreground/10" aria-hidden>
        <div
          className="h-1 rounded-full bg-foreground transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

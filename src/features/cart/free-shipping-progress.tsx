import { formatPrice } from "@/lib/money";

/** Barre de progression vers la livraison offerte. */
export function FreeShippingProgress({
  subtotal,
  remaining,
  threshold,
}: {
  subtotal: number;
  remaining: number;
  threshold: number;
}) {
  if (threshold <= 0 || subtotal === 0) return null;
  const pct = remaining === 0 ? 100 : Math.min(100, Math.round(((threshold - remaining) / threshold) * 100));
  return (
    <div className="space-y-2">
      <p className="text-xs">
        {remaining === 0 ? (
          <span className="eyebrow">Livraison offerte</span>
        ) : (
          <>
            Plus que <strong className="font-normal tabular-nums">{formatPrice(remaining)}</strong> pour la
            livraison offerte
          </>
        )}
      </p>
      <div className="h-px w-full bg-foreground/15" aria-hidden>
        <div className="h-px bg-foreground transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

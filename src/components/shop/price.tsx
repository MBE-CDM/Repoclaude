import { discountPercent, formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Prix avec prix barré et pourcentage de remise (couleur brique réservée aux promos). */
export function Price({
  price,
  salePrice,
  className,
}: {
  price: number;
  salePrice?: number | null;
  className?: string;
}) {
  const pct = discountPercent(price, salePrice);
  if (!pct) return <span className={cn("tabular-nums", className)}>{formatPrice(price)}</span>;
  return (
    <span className={cn("flex flex-wrap items-baseline gap-x-2 tabular-nums", className)}>
      <span className="text-accent">{formatPrice(salePrice!)}</span>
      <s className="text-muted-foreground" aria-label={`Prix initial ${formatPrice(price)}`}>
        {formatPrice(price)}
      </s>
      <span className="text-accent">-{pct} %</span>
    </span>
  );
}

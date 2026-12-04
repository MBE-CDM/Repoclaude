import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Prix : prix promo en gras, prix d'origine barré en gris (esprit Dawn). */
export function Price({
  price,
  salePrice,
  className,
}: {
  price: number;
  salePrice?: number | null;
  className?: string;
}) {
  const onSale = !!salePrice && salePrice < price;
  if (!onSale) return <span className={cn("tabular-nums", className)}>{formatPrice(price)}</span>;
  return (
    <span className={cn("flex flex-wrap items-baseline gap-x-2.5 tabular-nums", className)}>
      <span className="font-semibold">{formatPrice(salePrice!)}</span>
      <s className="text-muted-foreground" aria-label={`Prix initial ${formatPrice(price)}`}>
        {formatPrice(price)}
      </s>
    </span>
  );
}

/** Badges de vignette / fiche : Promotion, Épuisé. */
export function ProductBadges({
  onSale,
  soldOut,
  className,
}: {
  onSale: boolean;
  soldOut: boolean;
  className?: string;
}) {
  if (!onSale && !soldOut) return null;
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {soldOut && <span className="eyebrow bg-foreground px-2 py-1 text-background">Épuisé</span>}
      {onSale && !soldOut && (
        <span className="eyebrow bg-accent px-2 py-1 text-accent-foreground">Promotion</span>
      )}
    </span>
  );
}

import Image from "next/image";
import { skipOptimization } from "@/lib/images";
import Link from "next/link";

import { Price, ProductBadges } from "@/components/shop/price";

export type ProductCardData = {
  slug: string;
  name: string;
  price: number;
  salePrice: number | null;
  images: { url: string; alt: string | null }[];
  colors: { name: string; hex: string | null }[];
  isNew?: boolean;
  soldOut?: boolean;
};

/**
 * Vignette produit : image 4:5 sans cadre, seconde image au survol,
 * nom en capitales fines, pastilles couleur. Aucune bordure ni ombre.
 */
export function ProductCard({ product, priority }: { product: ProductCardData; priority?: boolean }) {
  const [first, second] = product.images;
  const onSale = !!product.salePrice && product.salePrice < product.price;
  return (
    <Link href={`/produit/${product.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden bg-secondary">
        {first && (
          <Image
            src={first.url}
            alt={first.alt ?? product.name}
            fill
            priority={priority}
            unoptimized={skipOptimization(first.url)}
            sizes="(min-width: 1024px) 25vw, 50vw"
            className="object-cover transition-transform duration-700 ease-editorial group-hover:scale-[1.03]"
          />
        )}
        {second && (
          <Image
            src={second.url}
            alt=""
            unoptimized={skipOptimization(second.url)}
            fill
            sizes="(min-width: 1024px) 25vw, 50vw"
            className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          />
        )}
        <ProductBadges onSale={onSale} soldOut={!!product.soldOut} className="absolute left-3 top-3" />
      </div>
      <div className="space-y-1.5 pt-3">
        <h3 className="text-[0.8125rem] font-normal uppercase tracking-[0.08em]">
          {product.name}
        </h3>
        <Price price={product.price} salePrice={product.salePrice} className="text-[0.8125rem]" />
        {product.colors.length > 1 && (
          <div className="flex gap-1.5 pt-1" aria-label={`${product.colors.length} couleurs`}>
            {product.colors.map((c) => (
              <span
                key={c.name}
                title={c.name}
                className="size-2.5 border border-foreground/20"
                style={{ backgroundColor: c.hex ?? undefined }}
              />
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}

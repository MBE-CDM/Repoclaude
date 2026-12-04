import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductCard } from "@/components/shop/product-card";
import { categoryPath } from "@/features/catalog/gender-page";
import { getProductCards, getPublicProduct } from "@/features/catalog/queries";
import { ProductView } from "@/features/product/product-view";
import { effectivePrice } from "@/lib/money";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string }; searchParams: { couleur?: string } };

const GENDER = { HOMME: "Homme", FEMME: "Femme", UNISEXE: "Unisexe" } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPublicProduct(params.slug);
  if (!p) return { title: "Produit introuvable" };
  const image = p.images[0]?.url;
  return {
    title: `${p.name} — ${p.category.name} ${GENDER[p.category.gender].toLowerCase()}`,
    description: p.description.slice(0, 160),
    alternates: { canonical: `/produit/${p.slug}` },
    openGraph: { title: p.name, description: p.description.slice(0, 160), images: image ? [image] : [] },
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const product = await getPublicProduct(params.slug);
  if (!product) notFound();

  const genderKey = product.category.gender === "HOMME" ? "homme" : "femme";
  const related = await getProductCards({ categoryId: product.categoryId, id: { not: product.id } }, 4);
  const inStock = product.variants.some((v) => v.stock > 0);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  // Données structurées (Google Shopping / résultats enrichis)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images.map((i) => (i.url.startsWith("http") ? i.url : `${siteUrl}${i.url}`)),
    sku: product.variants[0]?.sku,
    category: product.category.name,
    offers: {
      "@type": "Offer",
      priceCurrency: "MAD",
      price: (effectivePrice(product.price, product.salePrice) / 100).toFixed(2),
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${siteUrl}/produit/${product.slug}`,
    },
  };

  return (
    <div className="container pb-16 pt-4 lg:pt-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <nav aria-label="Fil d'Ariane" className="eyebrow mb-6 hidden gap-2 text-muted-foreground lg:flex">
        <Link href={`/${genderKey}`} className="hover:text-foreground">
          {GENDER[product.category.gender]}
        </Link>
        <span aria-hidden>/</span>
        <Link href={categoryPath(genderKey, product.category.slug)} className="hover:text-foreground">
          {product.category.name}
        </Link>
      </nav>

      <ProductView
        initialColor={searchParams.couleur}
        product={{
          name: product.name,
          description: product.description,
          price: product.price,
          salePrice: product.salePrice,
          gender: product.category.gender,
          breadcrumb: `${GENDER[product.category.gender]} · ${product.category.name}`,
          images: product.images.map((i) => ({
            url: i.url,
            alt: i.alt,
            credit: i.credit,
            creditUrl: i.creditUrl,
          })),
          variants: product.variants.map((v) => ({
            id: v.id,
            size: v.size,
            color: v.color,
            colorHex: v.colorHex,
            stock: v.stock,
          })),
        }}
      />

      {related.length > 0 && (
        <section className="mt-24 space-y-8" aria-labelledby="related-title">
          <h2 id="related-title" className="text-2xl font-normal md:text-3xl">
            Vous aimerez aussi
          </h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

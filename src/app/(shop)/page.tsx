import Image from "next/image";
import Link from "next/link";
import { Banknote, RotateCcw, ShieldCheck, Truck } from "lucide-react";

import { ProductCard } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import { categoryPath } from "@/features/catalog/gender-page";
import { getCategoriesForGender, getProductCards } from "@/features/catalog/queries";
import { getSettings } from "@/features/settings/queries";
import { skipOptimization } from "@/lib/images";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Accueil (esprit Dawn) : bannière, catégories, promotions, nouveautés, réassurance. */
export default async function HomePage() {
  const [hero, categories, onSale, newIn, settings] = await Promise.all([
    getProductCards({ featured: true }, 1, { createdAt: "asc" }),
    getCategoriesForGender("HOMME"),
    getProductCards({ salePrice: { not: null } }, 4, { updatedAt: "desc" }),
    getProductCards({}, 8, { createdAt: "desc" }),
    getSettings(),
  ]);
  // Une photo représentative par catégorie
  const covers = await Promise.all(
    categories.map((c) =>
      prisma.productImage.findFirst({
        where: { product: { categoryId: c.id, active: true, deletedAt: null } },
        orderBy: [{ product: { featured: "desc" } }, { position: "asc" }],
        select: { url: true },
      }),
    ),
  );
  const heroImage = hero[0]?.images[0];

  return (
    <>
      {/* Bannière */}
      <section className="relative">
        <div className="relative h-[70vh] min-h-[420px] w-full overflow-hidden bg-secondary md:h-[78vh]">
          {heroImage && (
            <Image
              src={heroImage.url}
              alt=""
              fill
              priority
              sizes="100vw"
              unoptimized={skipOptimization(heroImage.url)}
              className="object-cover object-top"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent" />
          <div className="container absolute inset-x-0 bottom-0 pb-12 text-white md:pb-16">
            <p className="eyebrow text-white/80">Nouvelle collection</p>
            <h1 className="mt-4 max-w-2xl text-5xl leading-[0.95] md:text-7xl">
              L&apos;élégance du quotidien, au masculin.
            </h1>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-white text-foreground hover:bg-white/90">
                <Link href="/homme">Voir la collection</Link>
              </Button>
              {hero[0] && (
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-white text-white hover:shadow-[inset_0_0_0_1px_white]"
                >
                  <Link href={`/produit/${hero[0].slug}`}>{hero[0].name}</Link>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Réassurance */}
      <ul className="container grid gap-4 border-b border-foreground/10 py-5 sm:grid-cols-3">
        {[
          {
            icon: Truck,
            text:
              settings.freeShippingMinItems > 0
                ? `Livraison offerte dès ${settings.freeShippingMinItems} articles`
                : "Livraison partout au Maroc",
          },
          settings.cashOnDelivery
            ? { icon: Banknote, text: "Paiement à la livraison" }
            : { icon: ShieldCheck, text: "Paiement sécurisé 3D Secure" },
          { icon: RotateCcw, text: "Retours sous 30 jours" },
        ].map(({ icon: Icon, text }) => (
          <li key={text} className="eyebrow flex items-center justify-center gap-2.5 text-muted-foreground">
            <Icon className="size-4 stroke-[1.25]" aria-hidden />
            {text}
          </li>
        ))}
      </ul>

      {/* Catégories */}
      <section aria-labelledby="cats" className="container py-14">
        <h2 id="cats" className="mb-8 text-4xl md:text-5xl">
          Nos catégories
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
          {categories.map((c, i) => (
            <Link key={c.id} href={categoryPath("homme", c.slug)} className="group block">
              <div className="relative aspect-square overflow-hidden bg-secondary">
                {covers[i] && (
                  <Image
                    src={covers[i]!.url}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 25vw, 50vw"
                    unoptimized={skipOptimization(covers[i]!.url)}
                    className="object-cover object-top transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                )}
              </div>
              <p className="eyebrow mt-3 underline-offset-4 group-hover:underline">
                {c.name}&nbsp;<span aria-hidden>→</span>
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Promotions */}
      {onSale.length > 0 && (
        <section aria-labelledby="sale" className="container py-10">
          <div className="mb-8 flex items-end justify-between">
            <h2 id="sale" className="text-4xl md:text-5xl">
              Promotions
            </h2>
            <Link href="/promotions" className="eyebrow link-underline">
              Tout voir
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
            {onSale.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Nouveautés */}
      <section aria-labelledby="new" className="container py-10">
        <div className="mb-8 flex items-end justify-between">
          <h2 id="new" className="text-4xl md:text-5xl">
            Nouveautés
          </h2>
          <Link href="/homme" className="eyebrow link-underline">
            Tous les produits
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
          {newIn.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
    </>
  );
}

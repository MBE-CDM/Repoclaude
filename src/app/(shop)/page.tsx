import Image from "next/image";
import { skipOptimization } from "@/lib/images";
import Link from "next/link";

import { ProductCard } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import { categoryPath } from "@/features/catalog/gender-page";
import { getCategoriesForGender, getProductCards } from "@/features/catalog/queries";
import { getSettings } from "@/features/settings/queries";
import { formatPrice } from "@/lib/money";

export const dynamic = "force-dynamic";

/** Accueil : hero éditorial, univers Femme / Homme, nouveautés, promotions, sélection. */
export default async function HomePage() {
  const [women, men, newIn, onSale, featured, womenCats, menCats, settings] = await Promise.all([
    getProductCards({ category: { gender: "FEMME" }, featured: true }, 1),
    getProductCards({ category: { gender: "HOMME" }, featured: true }, 1),
    getProductCards({}, 8, { createdAt: "desc" }),
    getProductCards({ salePrice: { not: null } }, 4, { updatedAt: "desc" }),
    getProductCards({ featured: true }, 4, { updatedAt: "desc" }),
    getCategoriesForGender("FEMME"),
    getCategoriesForGender("HOMME"),
    getSettings(),
  ]);

  const universes = [
    { label: "Femme", href: "/femme", product: women[0], key: "femme" as const, cats: womenCats },
    { label: "Homme", href: "/homme", product: men[0], key: "homme" as const, cats: menCats },
  ];

  return (
    <>
      {/* Hero éditorial */}
      <section
        aria-labelledby="hero-title"
        className="container grid gap-10 py-10 lg:grid-cols-[5fr_7fr] lg:gap-16 lg:py-16"
      >
        <div className="flex flex-col justify-center gap-8">
          <p className="eyebrow text-muted-foreground">Collection Automne — Hiver</p>
          <h1 id="hero-title" className="display text-6xl md:text-7xl xl:text-8xl">
            L&apos;essentiel,
            <br />
            <em>réinventé.</em>
          </h1>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            Des basiques en matières naturelles, coupés pour durer et se porter tous les jours.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/femme">Femme</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/homme">Homme</Link>
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-5">
          {universes.map((u, i) => (
            <Link key={u.label} href={u.href} className={i === 1 ? "group block md:mt-16" : "group block"}>
              <div className="relative aspect-[3/4] overflow-hidden bg-secondary">
                {u.product?.images[0] && (
                  <Image
                    src={u.product.images[0].url}
                    alt={`Collection ${u.label}`}
                    fill
                    priority
                    sizes="(min-width: 1024px) 30vw, 50vw"
                    unoptimized={skipOptimization(u.product.images[0].url)}
                    className="object-cover transition-transform duration-1000 ease-editorial group-hover:scale-[1.03]"
                  />
                )}
              </div>
              <div className="flex items-baseline justify-between pt-3">
                <span className="display text-2xl md:text-3xl">{u.label}</span>
                <span className="eyebrow link-underline hidden sm:inline">Découvrir</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Réassurance */}
      <div className="border-y border-foreground/10">
        <ul className="container flex flex-wrap justify-center gap-x-10 gap-y-2 py-4 text-center">
          {[
            settings.freeShippingThreshold > 0
              ? `Livraison offerte dès ${formatPrice(settings.freeShippingThreshold).replace(",00", "")}`
              : "Livraison offerte",
            "Retours sous 30 jours",
            "Paiement sécurisé 3D Secure",
          ].map((t) => (
            <li key={t} className="eyebrow text-muted-foreground">
              {t}
            </li>
          ))}
        </ul>
      </div>

      {/* Nouveautés */}
      <section aria-labelledby="new-title" className="container space-y-8 py-20">
        <div className="flex items-end justify-between">
          <div className="space-y-3">
            <p className="eyebrow text-muted-foreground">Cette semaine</p>
            <h2 id="new-title" className="display text-4xl md:text-5xl">
              Nouveautés
            </h2>
          </div>
          <Link href="/nouveautes" className="eyebrow link-underline">
            Tout voir
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
          {newIn.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* Univers : catégories */}
      <section aria-label="Catégories" className="container grid gap-px bg-foreground/10 md:grid-cols-2">
        {universes.map((u) => (
          <div key={u.label} className="space-y-6 bg-background p-8 md:p-12">
            <h2 className="display text-5xl">{u.label}</h2>
            <ul className="space-y-3">
              {u.cats.map((c) => (
                <li key={c.id}>
                  <Link href={categoryPath(u.key, c.slug)} className="eyebrow link-underline">
                    {c.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={u.href} className="eyebrow link-underline text-muted-foreground">
                  Tout voir
                </Link>
              </li>
            </ul>
          </div>
        ))}
      </section>

      {/* Promotions */}
      {onSale.length > 0 && (
        <section aria-labelledby="sale-title" className="container space-y-8 py-20">
          <div className="flex items-end justify-between">
            <div className="space-y-3">
              <p className="eyebrow text-accent">Prix doux</p>
              <h2 id="sale-title" className="display text-4xl md:text-5xl">
                Promotions
              </h2>
            </div>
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

      {/* Engagement */}
      <section className="bg-foreground py-24 text-background">
        <div className="container max-w-4xl text-center">
          <p className="eyebrow mb-8 text-background/60">Notre engagement</p>
          <p className="display text-4xl md:text-6xl">
            Moins de pièces, <em>mieux choisies</em>, portées plus longtemps.
          </p>
        </div>
      </section>

      {/* Sélection */}
      {featured.length > 0 && (
        <section aria-labelledby="featured-title" className="container space-y-8 py-20">
          <h2 id="featured-title" className="display text-4xl md:text-5xl">
            Notre sélection
          </h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

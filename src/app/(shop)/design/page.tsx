import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field";
import { ColorSelector } from "@/components/shop/color-selector";
import { Price } from "@/components/shop/price";
import { ProductCard, type ProductCardData } from "@/components/shop/product-card";
import { SizeSelector } from "@/components/shop/size-selector";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Direction artistique", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Proposition de direction artistique « Lin & Encre ».
 * Page de démonstration : rassemble palette, typographie, composants et
 * maquettes de l'accueil et de la fiche produit avec les vraies données.
 */

const PALETTE = [
  { name: "Encre", hex: "#141210", role: "Texte, boutons, logotype", dark: true },
  { name: "Taupe", hex: "#726658", role: "Texte secondaire", dark: true },
  { name: "Pierre", hex: "#B5A58C", role: "Beige profond, détails" },
  { name: "Sable", hex: "#E8E0D2", role: "Fonds des visuels" },
  { name: "Lin", hex: "#F3EEE6", role: "Fond général" },
  { name: "Coton", hex: "#FBF9F5", role: "Surfaces, cartes" },
  { name: "Brique", hex: "#8E3B2A", role: "Promotions uniquement", dark: true },
];

type DemoProduct = ProductCardData & { id: string; description: string; category: string };

async function getProducts(): Promise<DemoProduct[]> {
  const products = await prisma.product.findMany({
    where: { active: true, deletedAt: null },
    include: { images: { orderBy: { position: "asc" } }, variants: true, category: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return products.map((p, i) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    salePrice: p.salePrice,
    images: p.images,
    isNew: i < 4,
    description: p.description,
    category: `${p.category.gender === "HOMME" ? "Homme" : "Femme"} · ${p.category.name}`,
    colors: [...new Map(p.variants.map((v) => [v.color, { name: v.color, hex: v.colorHex }])).values()],
  }));
}

function SectionTitle({ index, title }: { index: string; title: string }) {
  return (
    <div className="flex items-baseline gap-6 border-b border-foreground/15 pb-4">
      <span className="eyebrow text-muted-foreground">{index}</span>
      <h2 className="display text-3xl md:text-4xl">{title}</h2>
    </div>
  );
}

export default async function DesignPage() {
  const products = await getProducts();
  const hero = products.find((p) => p.category === "Femme · Robes");
  const heroMen = products.find((p) => p.category === "Homme · Vestes");
  const pdp = products.find((p) => p.salePrice) ?? products[0]!;
  const pdpVariants = await prisma.productVariant.findMany({
    where: { product: { slug: pdp.slug }, color: pdp.colors[0]?.name },
  });
  const ORDER = ["XS", "S", "M", "L", "XL", "XXL"];
  const sizes = ORDER.map((size) => ({ size, stock: pdpVariants.find((v) => v.size === size)?.stock ?? 0 }));

  return (
    <div>
      {/* ------------------------------------------------------------------ */}
      {/* 1. Accueil : hero éditorial — texte à gauche, deux univers à droite */}
      {/* ------------------------------------------------------------------ */}
      <section
        aria-label="Aperçu de l'accueil"
        className="container grid gap-10 py-10 lg:grid-cols-[5fr_7fr] lg:gap-16 lg:py-16"
      >
        <div className="flex flex-col justify-center gap-8">
          <p className="eyebrow text-muted-foreground">Collection Automne — Hiver 2026</p>
          <h1 className="display text-6xl md:text-7xl xl:text-8xl">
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
          {[
            { p: hero, label: "Femme", href: "/femme" },
            { p: heroMen, label: "Homme", href: "/homme", offset: true },
          ].map(({ p, label, href, offset }) => (
            <Link key={label} href={href} className={offset ? "group block md:mt-16" : "group block"}>
              <div className="relative aspect-[3/4] overflow-hidden bg-secondary">
                {p?.images[0] && (
                  <Image
                    src={p.images[0].url}
                    alt=""
                    fill
                    priority
                    unoptimized
                    sizes="(min-width: 1024px) 30vw, 50vw"
                    className="object-cover transition-transform duration-1000 ease-editorial group-hover:scale-[1.03]"
                  />
                )}
              </div>
              <div className="flex items-baseline justify-between pt-3">
                <span className="display text-2xl md:text-3xl">{label}</span>
                <span className="eyebrow link-underline hidden sm:inline">Découvrir</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Bandeau de réassurance */}
      <div className="border-y border-foreground/10">
        <ul className="container flex flex-wrap justify-center gap-x-10 gap-y-2 py-4 text-center">
          {["Livraison offerte dès 500 MAD", "Retours sous 30 jours", "Paiement sécurisé 3D Secure"].map(
            (t) => (
              <li key={t} className="eyebrow text-muted-foreground">
                {t}
              </li>
            ),
          )}
        </ul>
      </div>

      {/* Nouveautés */}
      <section className="container space-y-8 py-20">
        <div className="flex items-end justify-between">
          <div className="space-y-3">
            <p className="eyebrow text-muted-foreground">Cette semaine</p>
            <h2 className="display text-4xl md:text-5xl">Nouveautés</h2>
          </div>
          <Link href="/nouveautes" className="eyebrow link-underline">
            Tout voir
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
          {products.slice(0, 8).map((p, i) => (
            <ProductCard key={p.id} product={p} priority={i < 4} />
          ))}
        </div>
      </section>

      {/* Citation éditoriale */}
      <section className="bg-foreground py-24 text-background">
        <div className="container max-w-4xl text-center">
          <p className="eyebrow mb-8 text-background/60">Notre engagement</p>
          <p className="display text-4xl md:text-6xl">
            Moins de pièces, <em>mieux choisies</em>, portées plus longtemps.
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 2. Fiche produit                                                    */}
      {/* ------------------------------------------------------------------ */}
      <section className="container space-y-10 py-20">
        <SectionTitle index="02" title="Fiche produit" />
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
          <div className="grid grid-cols-2 gap-1">
            {[...pdp.images, ...pdp.images].slice(0, 4).map((img, i) => (
              <div key={i} className="relative aspect-[4/5] bg-secondary">
                <Image
                  src={img.url}
                  alt={img.alt ?? ""}
                  fill
                  unoptimized
                  sizes="30vw"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
          <div className="space-y-8 lg:sticky lg:top-28 lg:self-start">
            <div className="space-y-3">
              <p className="eyebrow text-muted-foreground">{pdp.category}</p>
              <h1 className="text-xl font-normal uppercase tracking-[0.08em]">{pdp.name}</h1>
              <Price price={pdp.price} salePrice={pdp.salePrice} className="text-base" />
              <p className="text-xs text-muted-foreground">TTC, TVA 20 % incluse</p>
            </div>
            <ColorSelector options={pdp.colors} />
            <SizeSelector options={sizes} />
            <div className="space-y-3">
              <Button size="lg" className="w-full">
                Ajouter au panier
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Livraison en 48 h au Maroc · Retours gratuits sous 30 jours
              </p>
            </div>
            <details className="group border-t border-foreground/15 py-4" open>
              <summary className="eyebrow flex cursor-pointer list-none justify-between">
                Description <span className="transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="pt-4 text-sm leading-relaxed text-muted-foreground">{pdp.description}</p>
            </details>
            <details className="group border-y border-foreground/15 py-4">
              <summary className="eyebrow flex cursor-pointer list-none justify-between">
                Composition & entretien <span className="transition-transform group-open:rotate-45">+</span>
              </summary>
            </details>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 3. Système : palette, typographie, composants                      */}
      {/* ------------------------------------------------------------------ */}
      <section className="container space-y-10 py-20">
        <SectionTitle index="03" title="Palette « Lin & Encre »" />
        <div className="grid grid-cols-2 gap-px bg-foreground/10 sm:grid-cols-4 lg:grid-cols-7">
          {PALETTE.map((c) => (
            <div key={c.name} className="bg-background">
              <div
                className="flex aspect-square items-end border border-foreground/10 p-4"
                style={{ backgroundColor: c.hex, color: c.dark ? "#FBF9F5" : "#141210" }}
              >
                <span className="font-display text-2xl">{c.name}</span>
              </div>
              <div className="space-y-1 p-4">
                <p className="eyebrow">{c.hex}</p>
                <p className="text-xs text-muted-foreground">{c.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="container space-y-10 py-20">
        <SectionTitle index="04" title="Typographie" />
        <div className="grid gap-12 md:grid-cols-2">
          <div className="space-y-4">
            <p className="eyebrow text-muted-foreground">Titres — Cormorant Garamond Light</p>
            <p className="display text-7xl">
              Aa <em>Aa</em>
            </p>
            <p className="display text-4xl">
              Le vestiaire du quotidien, <em>sans compromis.</em>
            </p>
          </div>
          <div className="space-y-4">
            <p className="eyebrow text-muted-foreground">Texte & interface — Jost Light / Regular</p>
            <p className="text-7xl font-light">Aa</p>
            <p className="eyebrow">Capitales espacées · Navigation · Boutons</p>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              Corps de texte en Jost Light 14–16 px, interligne généreux. Les prix utilisent des chiffres
              tabulaires pour s&apos;aligner parfaitement :{" "}
              <Price price={45900} salePrice={36700} className="inline-flex text-foreground" />
            </p>
          </div>
        </div>
      </section>

      <section className="container space-y-10 py-20">
        <SectionTitle index="05" title="Composants" />
        <div className="grid gap-12 md:grid-cols-2">
          <div className="space-y-6">
            <p className="eyebrow text-muted-foreground">Boutons</p>
            <div className="flex flex-wrap gap-3">
              <Button>Ajouter au panier</Button>
              <Button variant="outline">Voir le panier</Button>
              <Button variant="secondary">Continuer</Button>
              <Button loading>Paiement</Button>
            </div>
            <Button size="lg" className="w-full">
              Payer 734,00 MAD
            </Button>
          </div>
          <div className="space-y-6">
            <p className="eyebrow text-muted-foreground">Champs « filet »</p>
            <FormField label="Email" name="demo-email" defaultValue="yasmine@example.com" />
            <FormField label="Ville" name="demo-city" errors={["Veuillez indiquer votre ville."]} />
          </div>
        </div>
      </section>
    </div>
  );
}

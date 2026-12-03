"use client";

import * as React from "react";
import { skipOptimization } from "@/lib/images";
import Image from "next/image";

import { Button } from "@/components/ui/button";
import { Price } from "@/components/shop/price";
import { addToCartAction } from "@/features/cart/actions";
import { useCart } from "@/features/cart/cart-context";
import { SizeGuide } from "@/features/product/size-guide";
import { cn } from "@/lib/utils";

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"];

export type ProductViewData = {
  name: string;
  description: string;
  price: number;
  salePrice: number | null;
  gender: "HOMME" | "FEMME" | "UNISEXE";
  breadcrumb: string;
  images: { url: string; alt: string | null; credit?: string | null; creditUrl?: string | null }[];
  variants: { id: string; size: string; color: string; colorHex: string | null; stock: number }[];
};

/**
 * Fiche produit interactive.
 *  - Galerie : grille sur ordinateur, carrousel à défilement sur mobile.
 *  - Couleur → les tailles épuisées de cette couleur sont barrées et désactivées.
 *  - « Ajouter au panier » ouvre le mini-panier ; bouton fixé en bas d'écran sur mobile.
 */
export function ProductView({ product, initialColor }: { product: ProductViewData; initialColor?: string }) {
  const { run, pending } = useCart();

  const colors = React.useMemo(() => {
    const map = new Map<string, { name: string; hex: string | null; inStock: boolean }>();
    for (const v of product.variants) {
      const c = map.get(v.color) ?? { name: v.color, hex: v.colorHex, inStock: false };
      c.inStock ||= v.stock > 0;
      map.set(v.color, c);
    }
    return [...map.values()];
  }, [product.variants]);

  const defaultColor =
    colors.find((c) => c.name.toLowerCase() === initialColor?.toLowerCase())?.name ??
    colors.find((c) => c.inStock)?.name ??
    colors[0]?.name;
  const [color, setColor] = React.useState(defaultColor);
  const [size, setSize] = React.useState<string | null>(null);
  const [sizeError, setSizeError] = React.useState(false);
  const sizeRef = React.useRef<HTMLFieldSetElement>(null);

  const sizes = SIZE_ORDER.flatMap((s) => {
    const v = product.variants.find((x) => x.color === color && x.size === s);
    return v ? [v] : [];
  });
  const selected = sizes.find((v) => v.size === size);

  // Images de la couleur choisie (texte alternatif), sinon toutes
  const images = React.useMemo(() => {
    const own = product.images.filter((i) => color && i.alt?.toLowerCase().includes(color.toLowerCase()));
    const rest = product.images.filter((i) => !own.includes(i));
    return own.length ? [...own, ...rest] : product.images;
  }, [product.images, color]);

  const [slide, setSlide] = React.useState(0);
  const scroller = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    scroller.current?.scrollTo({ left: 0 });
    setSlide(0);
  }, [color]);

  function chooseColor(name: string) {
    setColor(name);
    // La taille reste sélectionnée si elle existe en stock dans la nouvelle couleur
    const v = product.variants.find((x) => x.color === name && x.size === size);
    if (!v || v.stock === 0) setSize(null);
    const url = new URL(window.location.href);
    url.searchParams.set("couleur", name);
    window.history.replaceState(null, "", url);
  }

  async function add() {
    if (!selected) {
      setSizeError(true);
      sizeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      (sizeRef.current?.querySelector("button:not(:disabled)") as HTMLButtonElement | null)?.focus();
      return;
    }
    await run(() => addToCartAction(selected.id, 1), { openOnSuccess: true, silentSuccess: true });
  }

  const soldOut = !colors.some((c) => c.inStock);
  const addLabel = soldOut ? "Épuisé" : selected ? "Ajouter au panier" : "Choisir une taille";

  return (
    <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
      {/* Galerie */}
      <div>
        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            setSlide(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="-mx-[clamp(1rem,3.5vw,3rem)] flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-1 lg:overflow-visible [&::-webkit-scrollbar]:hidden"
          aria-label="Photos du produit"
        >
          {images.map((img, i) => (
            <div
              key={img.url}
              className="relative aspect-[4/5] w-full shrink-0 snap-center bg-secondary lg:w-auto"
            >
              <Image
                src={img.url}
                alt={img.alt ?? product.name}
                fill
                priority={i === 0}
                sizes="(min-width: 1024px) 30vw, 100vw"
                unoptimized={skipOptimization(img.url)}
                className="object-cover"
              />
            </div>
          ))}
        </div>
        {images.length > 1 && (
          <div className="mt-3 flex justify-center gap-1.5 lg:hidden" aria-hidden>
            {images.map((img, i) => (
              <span
                key={img.url}
                className={cn(
                  "h-px w-6 transition-colors",
                  i === slide ? "bg-foreground" : "bg-foreground/20",
                )}
              />
            ))}
          </div>
        )}
        {/* Crédits photographes (obligatoires pour les photos Unsplash) */}
        {(() => {
          const credits = [
            ...new Map(images.filter((i) => i.credit).map((i) => [i.credit, i.creditUrl])).entries(),
          ];
          return credits.length ? (
            <p className="mt-3 text-[0.6875rem] text-muted-foreground">
              Photos :{" "}
              {credits.map(([name, url], i) => (
                <span key={name}>
                  {i > 0 && ", "}
                  <a
                    href={url ?? "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    {name}
                  </a>
                </span>
              ))}{" "}
              sur{" "}
              <a
                href="https://unsplash.com/?utm_source=mbe_stylishdress&utm_medium=referral"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
              >
                Unsplash
              </a>
            </p>
          ) : null;
        })()}
      </div>

      {/* Informations et achat */}
      <div className="space-y-8 lg:sticky lg:top-28 lg:self-start">
        <div className="space-y-3">
          <p className="eyebrow text-muted-foreground">{product.breadcrumb}</p>
          <h1 className="text-xl font-normal uppercase tracking-[0.08em] md:text-2xl">{product.name}</h1>
          <Price price={product.price} salePrice={product.salePrice} className="text-base" />
          <p className="text-xs text-muted-foreground">TTC, TVA 20 % incluse</p>
        </div>

        {colors.length > 0 && (
          <fieldset className="space-y-3">
            <legend className="eyebrow">
              Couleur <span className="text-muted-foreground">— {color}</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {colors.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  aria-label={`${c.name}${c.inStock ? "" : " (épuisé)"}`}
                  aria-pressed={c.name === color}
                  onClick={() => chooseColor(c.name)}
                  className={cn(
                    "relative size-10 p-[3px] ring-1 transition-all",
                    c.name === color ? "ring-foreground" : "ring-transparent hover:ring-foreground/30",
                    !c.inStock && "opacity-40",
                  )}
                >
                  <span
                    className="block size-full border border-foreground/10"
                    style={{ backgroundColor: c.hex ?? undefined }}
                  />
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset ref={sizeRef} className="space-y-3" aria-describedby={sizeError ? "size-error" : undefined}>
          <div className="flex items-baseline justify-between">
            <legend className="eyebrow">Taille</legend>
            <SizeGuide gender={product.gender} />
          </div>
          <div
            className={cn(
              "grid grid-cols-6 border-l border-t border-foreground/15 transition-colors",
              sizeError && "border-accent",
            )}
          >
            {sizes.map((v) => {
              const out = v.stock === 0;
              const active = v.size === size;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={out}
                  aria-pressed={active}
                  aria-label={`Taille ${v.size}${out ? " (épuisée)" : ""}`}
                  onClick={() => {
                    setSize(v.size);
                    setSizeError(false);
                  }}
                  className={cn(
                    "relative h-12 border-b border-r border-foreground/15 text-xs tracking-[0.1em] transition-colors",
                    active ? "bg-foreground text-background" : "hover:bg-card",
                    out && "cursor-not-allowed text-muted-foreground/50 hover:bg-transparent",
                  )}
                >
                  {v.size}
                  {out && (
                    <span
                      aria-hidden
                      className="absolute inset-0 m-auto h-px w-8 -rotate-[24deg] bg-muted-foreground/40"
                    />
                  )}
                </button>
              );
            })}
          </div>
          <p
            id="size-error"
            className={cn("h-4 text-xs", sizeError ? "text-accent" : "text-muted-foreground")}
            aria-live="polite"
          >
            {sizeError
              ? "Choisissez une taille."
              : selected && selected.stock <= 3
                ? `Dernières pièces : plus que ${selected.stock} en stock`
                : ""}
          </p>
        </fieldset>

        {/* Bouton : fixé en bas sur mobile, dans le flux sur ordinateur */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-foreground/10 bg-background/95 p-4 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0">
          <Button
            size="lg"
            className="w-full"
            onClick={add}
            loading={pending}
            disabled={soldOut}
            data-testid="add-to-cart"
          >
            {addLabel}
          </Button>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          Livraison en 48 h au Maroc · Retours sous 30 jours · Paiement sécurisé 3D Secure
        </p>

        <div>
          <details className="group border-t border-foreground/15 py-4" open>
            <summary className="eyebrow flex cursor-pointer list-none justify-between">
              Description{" "}
              <span className="transition-transform group-open:rotate-45" aria-hidden>
                +
              </span>
            </summary>
            <p className="whitespace-pre-line pt-4 text-sm leading-relaxed text-muted-foreground">
              {product.description}
            </p>
          </details>
          <details className="group border-t border-foreground/15 py-4">
            <summary className="eyebrow flex cursor-pointer list-none justify-between">
              Livraison & retours{" "}
              <span className="transition-transform group-open:rotate-45" aria-hidden>
                +
              </span>
            </summary>
            <p className="pt-4 text-sm leading-relaxed text-muted-foreground">
              Livraison au Maroc sous 48 à 72 h, à l&apos;international sous 5 à 10 jours ouvrés. Retours
              acceptés sous 30 jours, articles non portés avec étiquettes.
            </p>
          </details>
          <details className="group border-y border-foreground/15 py-4">
            <summary className="eyebrow flex cursor-pointer list-none justify-between">
              Entretien{" "}
              <span className="transition-transform group-open:rotate-45" aria-hidden>
                +
              </span>
            </summary>
            <p className="pt-4 text-sm leading-relaxed text-muted-foreground">
              Lavage en machine à 30 °C, sur l&apos;envers. Ne pas utiliser de sèche-linge. Repassage doux.
            </p>
          </details>
        </div>
      </div>
    </div>
  );
}

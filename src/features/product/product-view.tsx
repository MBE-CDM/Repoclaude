"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Check, Gift, Link2, Minus, Plus, Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Price, ProductBadges } from "@/components/shop/price";
import { addToCartAction } from "@/features/cart/actions";
import { useCart } from "@/features/cart/cart-context";
import { MAX_QTY_PER_LINE } from "@/features/cart/types";
import { SizeGuide } from "@/features/product/size-guide";
import { skipOptimization } from "@/lib/images";
import { sizeLabel } from "@/lib/sizes";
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
 * Fiche produit (mobile-first, esprit Dawn).
 *  - Galerie : carrousel à glisser + compteur « 1 / 7 » sur mobile ; image
 *    principale + miniatures sur ordinateur. Changer de couleur affiche sa photo.
 *  - Variantes en pastilles ; indisponible = barrée et grisée.
 *  - Quantité (– / +) avec « (N dans le panier) ».
 *  - « Ajouter au panier » (contour) → pop-up ; « Commander maintenant » (noir) → paiement.
 */
export function ProductView({ product, initialColor }: { product: ProductViewData; initialColor?: string }) {
  const router = useRouter();
  const { cart, run, pending, showAdded } = useCart();

  // --- Couleurs et disponibilité -------------------------------------------------
  const colors = React.useMemo(() => {
    const map = new Map<string, { name: string; hex: string | null; inStock: boolean }>();
    for (const v of product.variants) {
      const c = map.get(v.color) ?? { name: v.color, hex: v.colorHex, inStock: false };
      c.inStock ||= v.stock > 0;
      map.set(v.color, c);
    }
    return [...map.values()];
  }, [product.variants]);
  const soldOut = !colors.some((c) => c.inStock);
  const onSale = !!product.salePrice && product.salePrice < product.price;

  // Couleur par défaut : la première qui a une photo et du stock (la photo affichée correspond)
  const hasPhoto = (name: string) =>
    product.images.some((i) => i.alt?.toLowerCase().endsWith(`— ${name.toLowerCase()}`));
  const firstAvailable =
    colors.find((c) => c.inStock && hasPhoto(c.name))?.name ??
    colors.find((c) => c.inStock)?.name ??
    colors[0]?.name;
  const [color, setColor] = React.useState(
    colors.find((c) => c.name.toLowerCase() === initialColor?.toLowerCase())?.name ?? firstAvailable,
  );
  const [size, setSize] = React.useState<string | null>(null);
  const [sizeError, setSizeError] = React.useState(false);
  const [qty, setQty] = React.useState(1);

  const sizes = SIZE_ORDER.flatMap((s) => {
    const v = product.variants.find((x) => x.color === color && x.size === s);
    return v ? [v] : [];
  });
  const selected = sizes.find((v) => v.size === size);
  const inCart = selected ? (cart.lines.find((l) => l.variantId === selected.id)?.quantity ?? 0) : 0;
  const maxQty = selected
    ? Math.max(0, Math.min(selected.stock, MAX_QTY_PER_LINE) - inCart)
    : MAX_QTY_PER_LINE;

  // --- Galerie --------------------------------------------------------------------
  const imageIndexForColor = (name?: string) =>
    product.images.findIndex((i) => name && i.alt?.toLowerCase().endsWith(`— ${name.toLowerCase()}`));
  const [current, setCurrent] = React.useState(() => Math.max(0, imageIndexForColor(color)));
  const scroller = React.useRef<HTMLDivElement>(null);
  const total = product.images.length;

  const goTo = React.useCallback((i: number) => {
    setCurrent(i);
    const el = scroller.current;
    if (el && el.offsetParent !== null) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }, []);

  // Position initiale du carrousel mobile (couleur passée dans l'URL)
  React.useEffect(() => {
    const el = scroller.current;
    if (el && current > 0) el.scrollTo({ left: current * el.clientWidth });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function chooseColor(name: string) {
    setColor(name);
    const v = product.variants.find((x) => x.color === name && x.size === size);
    if (!v || v.stock === 0) setSize(null);
    setQty(1);
    const idx = imageIndexForColor(name);
    if (idx >= 0) goTo(idx); // pas de photo dédiée : on garde la photo affichée
    const url = new URL(window.location.href);
    url.searchParams.set("couleur", name);
    window.history.replaceState(null, "", url);
  }

  // --- Achat ------------------------------------------------------------------------
  async function add(goToCheckout: boolean) {
    if (!selected) {
      setSizeError(true);
      document.getElementById("taille")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const ok = await run(() => addToCartAction(selected.id, qty), { silentSuccess: true });
    if (!ok) return;
    if (goToCheckout) {
      router.push("/commande");
      return;
    }
    showAdded({
      name: product.name,
      image: product.images[Math.max(0, imageIndexForColor(color))]?.url ?? product.images[0]?.url ?? null,
      details: `${color} · ${sizeLabel(selected.size)}`,
      quantity: qty,
    });
    setQty(1);
  }

  const credits = [
    ...new Map(product.images.filter((i) => i.credit).map((i) => [i.credit, i.creditUrl])).entries(),
  ];
  const pill = "border px-4 py-2.5 text-xs tracking-[0.08em] transition-colors";
  const pillOn = "border-foreground bg-foreground text-background";
  const pillOff = "border-foreground/25 hover:border-foreground";
  const pillDisabled =
    "cursor-not-allowed border-foreground/10 text-muted-foreground/60 line-through hover:border-foreground/10";

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-14">
      {/* ---------------- Galerie ---------------- */}
      <div>
        {/* Mobile : carrousel à glisser */}
        <div className="relative lg:hidden">
          <div
            ref={scroller}
            onScroll={(e) => {
              const el = e.currentTarget;
              const i = Math.round(el.scrollLeft / el.clientWidth);
              if (i !== current) setCurrent(i);
            }}
            className="-mx-[clamp(1rem,3.5vw,3rem)] flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Photos du produit"
          >
            {product.images.map((img, i) => (
              <div key={img.url} className="relative aspect-[4/5] w-full shrink-0 snap-center bg-secondary">
                <Image
                  src={img.url}
                  alt={img.alt ?? product.name}
                  fill
                  priority={i === 0}
                  sizes="100vw"
                  unoptimized={skipOptimization(img.url)}
                  className="object-cover"
                />
              </div>
            ))}
          </div>
          {total > 1 && (
            <span
              className="eyebrow absolute bottom-3 right-0 bg-background/90 px-2.5 py-1 tabular-nums"
              data-testid="gallery-counter"
            >
              {current + 1} / {total}
            </span>
          )}
        </div>

        {/* Ordinateur : image principale + miniatures */}
        <div className="hidden lg:block">
          <div className="relative aspect-[4/5] bg-secondary">
            {product.images[current] && (
              <Image
                key={product.images[current].url}
                src={product.images[current].url}
                alt={product.images[current].alt ?? product.name}
                fill
                priority
                sizes="55vw"
                unoptimized={skipOptimization(product.images[current].url)}
                className="object-cover"
                data-testid="main-image"
              />
            )}
          </div>
          {total > 1 && (
            <ul className="mt-3 grid grid-cols-7 gap-2" aria-label="Miniatures">
              {product.images.map((img, i) => (
                <li key={img.url}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-label={`Photo ${i + 1}`}
                    aria-current={i === current}
                    className={cn(
                      "relative block aspect-[4/5] w-full bg-secondary ring-offset-2 transition",
                      i === current ? "ring-1 ring-foreground" : "opacity-70 hover:opacity-100",
                    )}
                  >
                    <Image
                      src={img.url}
                      alt=""
                      fill
                      sizes="80px"
                      unoptimized={skipOptimization(img.url)}
                      className="object-cover"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {credits.length > 0 && (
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
        )}
      </div>

      {/* ---------------- Informations & achat ---------------- */}
      <div className="space-y-7 lg:sticky lg:top-44 lg:self-start">
        <div className="space-y-3">
          <h1 className="font-sans text-xl font-normal uppercase tracking-[0.08em] md:text-2xl">
            {product.name}
          </h1>
          <div className="flex flex-wrap items-center gap-3">
            <Price price={product.price} salePrice={product.salePrice} className="text-lg" />
            <ProductBadges onSale={onSale} soldOut={soldOut} />
          </div>
          <p className="text-xs text-muted-foreground">
            Taxes incluses. Frais d&apos;expédition calculés à la commande.
          </p>
        </div>

        {/* Couleur */}
        <fieldset>
          <legend className="mb-3 text-sm">
            Couleur : <span className="text-muted-foreground">{color}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => (
              <button
                key={c.name}
                type="button"
                disabled={!c.inStock}
                aria-pressed={c.name === color}
                aria-label={`${c.name}${c.inStock ? "" : " (indisponible)"}`}
                onClick={() => chooseColor(c.name)}
                className={cn(
                  "flex items-center gap-2",
                  pill,
                  c.name === color ? pillOn : pillOff,
                  !c.inStock && pillDisabled,
                )}
              >
                <span
                  className="size-3 border border-foreground/15"
                  style={{ backgroundColor: c.hex ?? undefined }}
                  aria-hidden
                />
                {c.name}
              </button>
            ))}
          </div>
        </fieldset>

        {/* Taille */}
        <fieldset id="taille" aria-describedby={sizeError ? "size-error" : undefined}>
          <div className="mb-3 flex items-baseline justify-between">
            <legend className="text-sm">
              Taille {size && <span className="text-muted-foreground">: {sizeLabel(size)}</span>}
            </legend>
            <SizeGuide gender={product.gender} />
          </div>
          <div className="flex flex-wrap gap-2">
            {sizes.map((v) => {
              const out = v.stock === 0;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={out}
                  aria-pressed={v.size === size}
                  aria-label={`Taille ${sizeLabel(v.size)}${out ? " (indisponible)" : ""}`}
                  onClick={() => {
                    setSize(v.size);
                    setSizeError(false);
                    setQty(1);
                  }}
                  className={cn(
                    "min-w-[3.25rem]",
                    pill,
                    v.size === size ? pillOn : pillOff,
                    out && pillDisabled,
                  )}
                >
                  {sizeLabel(v.size)}
                </button>
              );
            })}
          </div>
          <p
            id="size-error"
            className={cn("mt-2 min-h-4 text-xs", sizeError ? "text-accent" : "text-muted-foreground")}
            aria-live="polite"
          >
            {sizeError
              ? "Veuillez choisir une taille."
              : selected && selected.stock <= 3
                ? `Plus que ${selected.stock} en stock`
                : ""}
          </p>
        </fieldset>

        {/* Quantité */}
        <div className="space-y-2">
          <p className="text-sm">
            Quantité{" "}
            <span className="text-muted-foreground" data-testid="in-cart">
              ({inCart} dans le panier)
            </span>
          </p>
          <div
            className="inline-flex items-center border border-foreground/30"
            role="group"
            aria-label="Quantité"
          >
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              disabled={qty <= 1}
              className="flex size-12 items-center justify-center disabled:opacity-30"
              aria-label="Diminuer la quantité"
            >
              <Minus className="size-4" />
            </button>
            <span className="w-10 text-center tabular-nums" aria-live="polite" data-testid="qty">
              {qty}
            </span>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(Math.max(1, maxQty), q + 1))}
              disabled={qty >= maxQty}
              className="flex size-12 items-center justify-center disabled:opacity-30"
              aria-label="Augmenter la quantité"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>

        {/* Achat */}
        <div className="grid gap-3">
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => add(false)}
            loading={pending}
            disabled={soldOut || (!!selected && maxQty === 0)}
            data-testid="add-to-cart"
          >
            {soldOut ? "Épuisé" : "Ajouter au panier"}
          </Button>
          <Button
            size="lg"
            className="w-full"
            onClick={() => add(true)}
            disabled={pending || soldOut || (!!selected && maxQty === 0)}
            data-testid="buy-now"
          >
            Commander maintenant
          </Button>
        </div>

        {/* Description */}
        <div className="space-y-5 border-t border-foreground/10 pt-6">
          <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed text-foreground/80">
            {product.description}
          </p>
          <div className="flex gap-3 border border-foreground/15 bg-secondary/50 p-4 text-sm">
            <Gift className="mt-0.5 size-5 shrink-0 stroke-[1.25]" aria-hidden />
            <p>
              Nous proposons un packaging spécial sur demande. Choisissez-le et confirmez-le lors de votre
              commande.
            </p>
          </div>
          <ShareButton title={product.name} />
        </div>

        <details className="group border-t border-foreground/10 py-4">
          <summary className="flex cursor-pointer list-none justify-between text-sm">
            Livraison & retours{" "}
            <span className="transition-transform group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <p className="pt-3 text-sm leading-relaxed text-muted-foreground">
            Livraison partout au Maroc en 24 à 72 h, offerte dès 3 articles. Paiement par carte ou à la
            livraison. Retours acceptés sous 30 jours.
          </p>
        </details>
      </div>
    </div>
  );
}

/** Bouton « Partager » : option « Copier le lien » (+ partage natif sur mobile). */
function ShareButton({ title }: { title: string }) {
  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [url, setUrl] = React.useState("");
  const [canShare, setCanShare] = React.useState(false);
  React.useEffect(() => {
    setUrl(window.location.href);
    setCanShare(typeof navigator.share === "function");
  }, [open]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Lien copié.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copie impossible : sélectionnez le lien manuellement.");
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-2 text-sm underline-offset-4 hover:underline"
      >
        <Share2 className="size-4 stroke-[1.5]" /> Partager
      </button>
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            readOnly
            value={url}
            aria-label="Lien du produit"
            onFocus={(e) => e.currentTarget.select()}
            className="h-10 min-w-0 flex-1 border border-foreground/20 bg-transparent px-3 text-xs"
          />
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            {copied ? <Check /> : <Link2 />} Copier le lien
          </Button>
          {canShare && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigator.share({ title, url }).catch(() => {})}
            >
              Plus…
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

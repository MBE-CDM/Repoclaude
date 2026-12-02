"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription } from "@/components/ui/sheet";
import { useCart } from "@/features/cart/cart-context";
import { CartLine } from "@/features/cart/cart-line";
import { FreeShippingProgress } from "@/features/cart/free-shipping-progress";
import { formatPrice } from "@/lib/money";

/** Mini-panier latéral : s'ouvre à l'ajout, avec un bouton « Commander » direct. */
export function MiniCart() {
  const { cart, open, setOpen, pending } = useCart();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent title={`Panier (${cart.count})`} aria-describedby="mini-cart-desc">
        <SheetDescription id="mini-cart-desc" className="sr-only">
          Récapitulatif de votre panier
        </SheetDescription>
        {cart.lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
            <p className="display text-3xl">Votre panier est vide</p>
            <Button variant="outline" onClick={() => setOpen(false)} asChild>
              <Link href="/nouveautes">Découvrir les nouveautés</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="border-b border-foreground/10 px-6 py-4">
              <FreeShippingProgress
                subtotal={cart.subtotal}
                remaining={cart.remainingForFreeShipping}
                threshold={cart.freeShippingThreshold}
              />
            </div>
            <ul className="flex-1 space-y-6 overflow-y-auto px-6 py-6" aria-busy={pending}>
              {cart.lines.map((l) => (
                <CartLine key={l.id} line={l} compact />
              ))}
            </ul>
            <div className="shrink-0 space-y-4 border-t border-foreground/10 p-6">
              <div className="flex items-baseline justify-between">
                <span className="eyebrow">Sous-total</span>
                <span className="tabular-nums">{formatPrice(cart.subtotal)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                TTC. Livraison et codes promo calculés à l&apos;étape suivante.
              </p>
              <Button asChild size="lg" className="w-full" onClick={() => setOpen(false)}>
                <Link href="/commande">Commander</Link>
              </Button>
              <Button asChild variant="outline" className="w-full" onClick={() => setOpen(false)}>
                <Link href="/panier">Voir le panier</Link>
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Bouton panier de l'en-tête (ouvre le mini-panier). */
export function CartButton() {
  const { cart, setOpen } = useCart();
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="eyebrow link-underline whitespace-nowrap"
      aria-label={`Panier, ${cart.count} article${cart.count > 1 ? "s" : ""}`}
      data-testid="cart-button"
    >
      <span className="hidden sm:inline">
        Panier <span className="tabular-nums">({cart.count})</span>
      </span>
      <span className="flex items-center gap-1.5 sm:hidden" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.25">
          <path d="M5 8h14l-1 13H6L5 8Z" />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" />
        </svg>
        <span className="tabular-nums">{cart.count}</span>
      </span>
    </button>
  );
}

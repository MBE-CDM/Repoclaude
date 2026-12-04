"use client";

import * as React from "react";
import Link from "next/link";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { applyPromoCodeAction, removePromoCodeAction } from "@/features/cart/actions";
import { useCart } from "@/features/cart/cart-context";
import { CartLine } from "@/features/cart/cart-line";
import { FreeShippingProgress } from "@/features/cart/free-shipping-progress";
import { formatPrice, vatFromTTC } from "@/lib/money";

function SummaryRow({ label, value, accent }: { label: React.ReactNode; value: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={`tabular-nums ${accent ? "text-accent" : ""}`}>{value}</span>
    </div>
  );
}

/** Page panier : lignes modifiables + récapitulatif (totaux calculés par le serveur). */
export function CartPage() {
  const { cart, run, pending } = useCart();
  const [code, setCode] = React.useState("");
  const hasUnavailable = cart.lines.some((l) => !l.available);

  if (cart.lines.length === 0) {
    return (
      <div className="container flex flex-col items-center gap-6 py-32 text-center">
        <h1 className="text-3xl font-normal">Votre panier est vide</h1>
        <p className="text-sm text-muted-foreground">Découvrez nos essentiels du quotidien.</p>
        <div className="flex gap-3">
          <Button asChild>
            <Link href="/femme">Femme</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/homme">Homme</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container pb-32 pt-10 md:pt-14 lg:pb-16">
      <h1 className="mb-10 text-3xl font-normal md:text-[2.5rem]">
        Panier <span className="text-muted-foreground">({cart.count})</span>
      </h1>
      <div className="grid gap-12 lg:grid-cols-[1.6fr_1fr] lg:gap-16">
        <ul className="space-y-8 border-t border-foreground/15 pt-8" aria-busy={pending}>
          {cart.lines.map((l) => (
            <CartLine key={l.id} line={l} />
          ))}
        </ul>

        <aside
          className="space-y-6 bg-card p-6 md:p-8 lg:sticky lg:top-28 lg:self-start"
          aria-label="Récapitulatif"
        >
          <h2 className="eyebrow">Récapitulatif</h2>
          <FreeShippingProgress
            subtotal={cart.subtotal}
            remaining={cart.remainingForFreeShipping}
            threshold={cart.freeShippingThreshold}
            remainingItems={cart.remainingItemsForFreeShipping}
            minItems={cart.freeShippingMinItems}
            count={cart.count}
          />

          {/* Code promo */}
          {cart.promoCode && !cart.promoError ? (
            <div className="flex items-center justify-between border border-foreground/15 px-3 py-2 text-sm">
              <span>
                Code <span className="font-mono">{cart.promoCode}</span> appliqué
              </span>
              <button
                type="button"
                onClick={() => run(() => removePromoCodeAction())}
                className="p-1 text-muted-foreground hover:text-foreground"
                aria-label="Retirer le code promo"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run(() => applyPromoCodeAction(code))) setCode("");
              }}
              className="flex items-end gap-3"
            >
              <label className="flex-1">
                <span className="eyebrow mb-1 block text-muted-foreground">Code promo</span>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  autoComplete="off"
                  className="h-10 w-full border-0 border-b border-foreground/30 bg-transparent font-mono text-sm uppercase focus-visible:border-foreground focus-visible:outline-none"
                />
              </label>
              <Button type="submit" variant="outline" size="sm" loading={pending} disabled={!code.trim()}>
                Appliquer
              </Button>
            </form>
          )}
          {cart.promoCode && cart.promoError && (
            <p className="text-xs text-accent">
              {cart.promoCode} : {cart.promoError}
            </p>
          )}

          <div className="border-t border-foreground/15 pt-4">
            <SummaryRow label="Sous-total" value={formatPrice(cart.subtotal)} />
            {cart.discount > 0 && (
              <SummaryRow
                label={`Remise (${cart.promoCode})`}
                value={`-${formatPrice(cart.discount)}`}
                accent
              />
            )}
            <SummaryRow
              label="Livraison"
              value={cart.shippingFee ? formatPrice(cart.shippingFee) : "Offerte"}
            />
            <div className="mt-3 flex items-baseline justify-between border-t border-foreground/15 pt-4">
              <span className="eyebrow">Total TTC</span>
              <span className="text-2xl font-semibold tabular-nums" data-testid="cart-total">
                {formatPrice(cart.total)}
              </span>
            </div>
            <p className="pt-1 text-right text-xs text-muted-foreground">
              dont TVA 20 % : {formatPrice(vatFromTTC(cart.total))}
            </p>
          </div>

          {hasUnavailable && (
            <p className="text-xs text-accent">
              Certains articles ne sont plus disponibles : retirez-les pour commander.
            </p>
          )}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-foreground/10 bg-background/95 p-4 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0">
            <Button asChild size="lg" className="w-full" aria-disabled={hasUnavailable}>
              <Link
                href={hasUnavailable ? "#" : "/commande"}
                onClick={(e) => hasUnavailable && e.preventDefault()}
              >
                Commander · {formatPrice(cart.total)}
              </Link>
            </Button>
          </div>
          <ul className="space-y-1 text-xs text-muted-foreground">
            <li>Paiement sécurisé par carte (Visa, Mastercard, cartes marocaines) — 3D Secure</li>
            <li>Commande possible sans créer de compte</li>
            <li>Retours sous 30 jours</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";

import { BagIcon } from "@/components/icons";
import { useCart } from "@/features/cart/cart-context";

/** Icône panier avec compteur (mène à la page panier). */
export function CartButton() {
  const { cart } = useCart();
  return (
    <Link
      href="/panier"
      className="relative flex size-10 items-center justify-center hover:opacity-70"
      aria-label={`Panier, ${cart.count} article${cart.count > 1 ? "s" : ""}`}
      data-testid="cart-button"
    >
      <BagIcon className="size-[22px]" />
      {cart.count > 0 && (
        <span className="absolute bottom-1 right-0.5 flex min-w-[1.15rem] items-center justify-center rounded-full bg-foreground px-1 text-[0.6875rem] tabular-nums leading-[1.15rem] text-background">
          {cart.count}
        </span>
      )}
      <span className="sr-only" data-count>
        ({cart.count})
      </span>
    </Link>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useCart } from "@/features/cart/cart-context";
import { skipOptimization } from "@/lib/images";

/**
 * Pop-up « Article ajouté au panier » :
 * Voir le panier · Procéder au paiement · Continuer les achats.
 */
export function AddedToCartDialog() {
  const { open, setOpen, added, cart } = useCart();
  return (
    <Dialog open={open && !!added} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogTitle className="flex items-center gap-2 text-lg font-normal">
          <Check className="size-5" /> Article ajouté au panier
        </DialogTitle>
        <DialogDescription className="sr-only">
          Votre panier contient {cart.count} article(s).
        </DialogDescription>
        {added && (
          <div className="mt-5 flex gap-4">
            <div className="relative aspect-[4/5] w-20 shrink-0 bg-secondary">
              {added.image && (
                <Image
                  src={added.image}
                  alt=""
                  fill
                  sizes="80px"
                  unoptimized={skipOptimization(added.image)}
                  className="object-cover"
                />
              )}
            </div>
            <div className="text-sm">
              <p className="text-[0.9375rem]">{added.name}</p>
              <p className="mt-1 text-muted-foreground">{added.details}</p>
              <p className="mt-1 text-muted-foreground">Quantité : {added.quantity}</p>
            </div>
          </div>
        )}
        <div className="mt-6 grid gap-3">
          <Button asChild variant="outline" size="lg" onClick={() => setOpen(false)}>
            <Link href="/panier">Voir le panier ({cart.count})</Link>
          </Button>
          <Button asChild size="lg" onClick={() => setOpen(false)}>
            <Link href="/commande">Procéder au paiement</Link>
          </Button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="py-2 text-sm underline underline-offset-4"
          >
            Continuer les achats
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

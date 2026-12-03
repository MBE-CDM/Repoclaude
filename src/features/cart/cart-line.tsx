"use client";

import Image from "next/image";
import { skipOptimization } from "@/lib/images";
import Link from "next/link";
import { Minus, Plus } from "lucide-react";

import { useCart } from "@/features/cart/cart-context";
import { removeCartItemAction, updateCartItemAction } from "@/features/cart/actions";
import { MAX_QTY_PER_LINE, type CartLineView } from "@/features/cart/types";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Ligne de panier : image, infos, quantité (− / +), suppression. */
export function CartLine({ line, compact = false }: { line: CartLineView; compact?: boolean }) {
  const { run, pending } = useCart();
  const maxQty = Math.min(line.stock, MAX_QTY_PER_LINE);
  return (
    <li className={cn("flex gap-4", !line.available && "opacity-60")}>
      <Link
        href={`/produit/${line.slug}`}
        className={cn(
          "relative shrink-0 bg-secondary",
          compact ? "aspect-[4/5] w-20" : "aspect-[4/5] w-24 md:w-32",
        )}
      >
        {line.image && (
          <Image
            src={line.image}
            alt={line.name}
            fill
            sizes="128px"
            unoptimized={skipOptimization(line.image)}
            className="object-cover"
          />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <Link
            href={`/produit/${line.slug}`}
            className="text-[0.8125rem] uppercase tracking-[0.08em] hover:underline"
          >
            {line.name}
          </Link>
          <span className="shrink-0 text-sm tabular-nums">{formatPrice(line.unitPrice * line.quantity)}</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {line.color} · {line.size}
          {line.unitPrice < line.originalPrice && (
            <>
              {" "}
              · <s>{formatPrice(line.originalPrice)}</s>{" "}
              <span className="text-accent">{formatPrice(line.unitPrice)}</span>
            </>
          )}
        </p>
        {line.issue && (
          <p className={cn("mt-1 text-xs", line.available ? "text-muted-foreground" : "text-accent")}>
            {line.issue}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between pt-3">
          {line.available ? (
            <div
              className="flex items-center border border-foreground/20"
              role="group"
              aria-label={`Quantité de ${line.name}`}
            >
              <button
                type="button"
                className="flex size-8 items-center justify-center disabled:opacity-30"
                onClick={() =>
                  run(() => updateCartItemAction(line.id, line.quantity - 1), { silentSuccess: true })
                }
                disabled={pending}
                aria-label="Diminuer la quantité"
              >
                <Minus className="size-3" />
              </button>
              <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">
                {line.quantity}
              </span>
              <button
                type="button"
                className="flex size-8 items-center justify-center disabled:opacity-30"
                onClick={() =>
                  run(() => updateCartItemAction(line.id, line.quantity + 1), { silentSuccess: true })
                }
                disabled={pending || line.quantity >= maxQty}
                aria-label="Augmenter la quantité"
              >
                <Plus className="size-3" />
              </button>
            </div>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={() => run(() => removeCartItemAction(line.id), { silentSuccess: true })}
            disabled={pending}
            className="eyebrow link-underline text-muted-foreground"
          >
            Retirer
          </button>
        </div>
      </div>
    </li>
  );
}

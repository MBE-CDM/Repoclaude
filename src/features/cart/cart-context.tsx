"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { type CartActionResult } from "@/features/cart/actions";
import { type CartView } from "@/features/cart/types";

/** Article qui vient d'être ajouté (affiché dans la pop-up de confirmation). */
export type AddedItem = { name: string; image: string | null; details: string; quantity: number };

type CartContextValue = {
  cart: CartView;
  open: boolean;
  setOpen: (open: boolean) => void;
  added: AddedItem | null;
  showAdded: (item: AddedItem) => void;
  pending: boolean;
  /** Exécute une action panier, met à jour l'état et affiche les messages. */
  run: (
    action: () => Promise<CartActionResult>,
    opts?: { openOnSuccess?: boolean; silentSuccess?: boolean },
  ) => Promise<boolean>;
};

const CartContext = React.createContext<CartContextValue | null>(null);

export function CartProvider({
  initialCart,
  children,
}: {
  initialCart: CartView;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [cart, setCart] = React.useState(initialCart);
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [added, setAdded] = React.useState<AddedItem | null>(null);
  const showAdded = React.useCallback((item: AddedItem) => {
    setAdded(item);
    setOpen(true);
  }, []);

  // Le serveur reste la source de vérité : on se resynchronise après navigation
  React.useEffect(() => setCart(initialCart), [initialCart]);

  const run = React.useCallback<CartContextValue["run"]>(
    async (action, opts = {}) => {
      setPending(true);
      try {
        const result = await action();
        setCart(result.cart);
        if (!result.ok && result.message) toast.error(result.message);
        else if (result.ok && result.message && !opts.silentSuccess) toast.success(result.message);
        if (result.ok && opts.openOnSuccess) setOpen(true);
        router.refresh();
        return result.ok;
      } catch {
        toast.error("Une erreur est survenue. Vérifiez votre connexion et réessayez.");
        return false;
      } finally {
        setPending(false);
      }
    },
    [router],
  );

  const value = React.useMemo(
    () => ({ cart, open, setOpen, pending, run, added, showAdded }),
    [cart, open, pending, run, added, showAdded],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = React.useContext(CartContext);
  if (!ctx) throw new Error("useCart doit être utilisé dans <CartProvider>");
  return ctx;
}

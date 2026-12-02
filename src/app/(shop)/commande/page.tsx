import Link from "next/link";

import { Button } from "@/components/ui/button";

export const metadata = { title: "Commande", robots: { index: false } };

/** Checkout : implémenté à l'étape 5 (paiement CMI). */
export default function CheckoutPlaceholder() {
  return (
    <div className="container flex flex-col items-center gap-6 py-32 text-center">
      <h1 className="display text-5xl">Paiement</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Le paiement sécurisé par carte bancaire (CMI, 3D Secure) arrive à l&apos;étape 5 du développement.
      </p>
      <Button asChild variant="outline">
        <Link href="/panier">Retour au panier</Link>
      </Button>
    </div>
  );
}

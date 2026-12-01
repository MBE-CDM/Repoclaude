import Link from "next/link";
import { User } from "lucide-react";

import { getCurrentUser } from "@/lib/auth/guards";

/** En-tête provisoire de la boutique (complété à l'étape 4 : menu, recherche, panier). */
export async function SiteHeader() {
  const user = await getCurrentUser();
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME ?? "Maison Quotidien";
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="container flex h-16 items-center justify-between">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          {siteName}
        </Link>
        <nav aria-label="Compte">
          <Link
            href={user ? "/compte" : "/connexion"}
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-secondary"
          >
            <User className="size-4" aria-hidden />
            {user ? user.firstName : "Connexion"}
          </Link>
        </nav>
      </div>
    </header>
  );
}

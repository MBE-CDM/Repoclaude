import Link from "next/link";
import { ShoppingBag } from "lucide-react";

import { getCurrentUser } from "@/lib/auth/guards";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Maison Quotidien";

/**
 * En-tête éditorial : navigation texte en capitales espacées, logotype centré,
 * filet fin. Les liens Recherche / Panier seront branchés à l'étape 4.
 */
export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-40 border-b border-foreground/10 bg-background/90 backdrop-blur-md">
      <div className="container grid h-16 grid-cols-[1fr_auto_1fr] items-center md:h-20">
        <nav aria-label="Catégories" className="flex items-center gap-6">
          <button
            type="button"
            className="eyebrow flex items-center gap-3 md:hidden"
            aria-label="Ouvrir le menu"
          >
            <span aria-hidden className="flex w-5 flex-col gap-[5px]">
              <span className="h-px w-full bg-foreground" />
              <span className="h-px w-3/5 bg-foreground" />
            </span>
          </button>
          <Link href="/femme" className="eyebrow link-underline hidden md:inline">
            Femme
          </Link>
          <Link href="/homme" className="eyebrow link-underline hidden md:inline">
            Homme
          </Link>
          <Link href="/promotions" className="eyebrow link-underline hidden text-accent md:inline">
            Promotions
          </Link>
        </nav>

        <Link
          href="/"
          className="whitespace-nowrap text-center font-display text-base font-normal uppercase tracking-[0.16em] sm:text-2xl sm:tracking-[0.28em] md:text-[1.75rem]"
        >
          {SITE_NAME}
        </Link>

        <nav aria-label="Compte et panier" className="flex items-center justify-end gap-5 md:gap-7">
          <Link href="/recherche" className="eyebrow link-underline hidden md:inline">
            Rechercher
          </Link>
          <Link href={user ? "/compte" : "/connexion"} className="eyebrow link-underline hidden sm:inline">
            {user ? user.firstName : "Se connecter"}
          </Link>
          <Link
            href="/panier"
            className="eyebrow link-underline whitespace-nowrap"
            aria-label="Panier, 0 article"
          >
            <span className="hidden sm:inline">
              Panier <span className="tabular-nums">(0)</span>
            </span>
            <span className="flex items-center gap-1.5 sm:hidden" aria-hidden>
              <ShoppingBag className="size-5 stroke-[1.25]" />
              <span className="tabular-nums">0</span>
            </span>
          </Link>
        </nav>
      </div>
    </header>
  );
}

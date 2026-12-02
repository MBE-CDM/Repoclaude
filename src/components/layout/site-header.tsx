import Link from "next/link";

import { MobileMenu } from "@/components/layout/mobile-menu";
import { categoryPath } from "@/features/catalog/gender-page";
import { getCategoriesForGender } from "@/features/catalog/queries";
import { CartButton } from "@/features/cart/mini-cart";
import { getCurrentUser } from "@/lib/auth/guards";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Maison Quotidien";

/**
 * En-tête éditorial : navigation texte en capitales espacées, logotype centré,
 * filet fin. Sur mobile : menu latéral + icône panier.
 */
export async function SiteHeader() {
  const [user, women, men] = await Promise.all([
    getCurrentUser(),
    getCategoriesForGender("FEMME"),
    getCategoriesForGender("HOMME"),
  ]);
  const accountHref = user ? (user.role === "CLIENT" ? "/compte" : "/admin") : "/connexion";
  const accountLabel = user ? user.firstName : "Se connecter";
  const groups = [
    {
      label: "Femme",
      href: "/femme",
      categories: women.map((c) => ({ label: c.name, href: categoryPath("femme", c.slug) })),
    },
    {
      label: "Homme",
      href: "/homme",
      categories: men.map((c) => ({ label: c.name, href: categoryPath("homme", c.slug) })),
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-foreground/10 bg-background/90 backdrop-blur-md">
      <div className="container grid h-16 grid-cols-[1fr_auto_1fr] items-center md:h-20">
        <nav aria-label="Univers" className="flex items-center gap-6">
          <MobileMenu groups={groups} accountHref={accountHref} accountLabel={accountLabel} />
          <Link href="/femme" className="eyebrow link-underline hidden md:inline">
            Femme
          </Link>
          <Link href="/homme" className="eyebrow link-underline hidden md:inline">
            Homme
          </Link>
          <Link href="/nouveautes" className="eyebrow link-underline hidden lg:inline">
            Nouveautés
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
          <Link href={accountHref} className="eyebrow link-underline hidden sm:inline">
            {accountLabel}
          </Link>
          <CartButton />
        </nav>
      </div>
    </header>
  );
}

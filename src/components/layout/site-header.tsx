import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { AccountIcon, InstagramIcon, SearchIcon, WhatsappIcon } from "@/components/icons";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { categoryPath } from "@/features/catalog/gender-page";
import { getCategoriesForGender } from "@/features/catalog/queries";
import { CartButton } from "@/features/cart/cart-button";
import { getCurrentUser } from "@/lib/auth/guards";
import { INSTAGRAM_URL, formatWhatsapp, whatsappLink } from "@/lib/site";

/**
 * En-tête (esprit Dawn) : ligne utilitaire Instagram / WhatsApp, logo texte
 * centré, icônes recherche / compte / panier, menu des catégories
 * (burger sur mobile).
 */
export async function SiteHeader() {
  const [user, categories] = await Promise.all([getCurrentUser(), getCategoriesForGender("HOMME")]);
  const accountHref = user ? (user.role === "CLIENT" ? "/compte" : "/admin") : "/connexion";
  const menu = [
    { label: "Tous les produits", href: "/homme" },
    ...categories.map((c) => ({ label: c.name, href: categoryPath("homme", c.slug) })),
  ];
  const iconLink = "flex size-10 items-center justify-center hover:opacity-70";

  return (
    <header className="sticky top-0 z-40 border-b border-foreground/10 bg-background/95 backdrop-blur">
      {/* Ligne utilitaire */}
      <div className="border-b border-foreground/5">
        <div className="container flex h-9 items-center justify-between gap-4 text-[0.8125rem] text-muted-foreground">
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            className="hover:text-foreground"
          >
            <InstagramIcon className="size-[18px]" />
          </a>
          <a
            href={whatsappLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 truncate hover:text-foreground"
          >
            <WhatsappIcon className="size-4 shrink-0" />
            <span className="truncate">
              <span className="hidden sm:inline">Contactez-nous sur WhatsApp : </span>
              <span className="sm:hidden">WhatsApp : </span>
              {formatWhatsapp()}
            </span>
          </a>
        </div>
      </div>

      {/* Logo + icônes */}
      <div className="container grid h-16 grid-cols-[1fr_auto_1fr] items-center md:h-[4.5rem]">
        <div className="flex items-center">
          <MobileMenu
            items={menu}
            accountHref={accountHref}
            accountLabel={user ? "Mon compte" : "Se connecter"}
          />
        </div>
        <Link href="/" aria-label="MBE StylishDress — accueil" className="flex justify-center">
          <Logo className="sm:hidden" compact />
          <Logo className="hidden sm:inline-flex" />
        </Link>
        <nav aria-label="Recherche, compte et panier" className="flex items-center justify-end">
          <Link href="/recherche" aria-label="Rechercher" className={iconLink}>
            <SearchIcon className="size-[22px]" />
          </Link>
          <Link
            href={accountHref}
            aria-label={user ? "Mon compte" : "Se connecter"}
            className={`${iconLink} hidden sm:flex`}
          >
            <AccountIcon className="size-[22px]" />
          </Link>
          <CartButton />
        </nav>
      </div>

      {/* Menu desktop */}
      <nav aria-label="Catégories" className="hidden md:block">
        <ul className="container flex flex-wrap justify-center gap-x-7 gap-y-2 pb-4">
          {menu.map((m) => (
            <li key={m.href}>
              <Link href={m.href} className="eyebrow link-underline text-foreground/80 hover:text-foreground">
                {m.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}

import Link from "next/link";

import { Logo } from "@/components/brand/logo";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "MBE StylishDress";

const COLUMNS = [
  {
    title: "Aide",
    links: [
      ["Livraison", "/aide/livraison"],
      ["Retours", "/politique-de-retour"],
      ["Guide des tailles", "/guide-des-tailles"],
      ["Contact", "/contact"],
    ],
  },
  {
    title: "Boutique",
    links: [
      ["Femme", "/femme"],
      ["Homme", "/homme"],
      ["Promotions", "/promotions"],
      ["Nouveautés", "/nouveautes"],
    ],
  },
  {
    title: "Informations",
    links: [
      ["CGV", "/cgv"],
      ["Mentions légales", "/mentions-legales"],
      ["Confidentialité", "/confidentialite"],
      ["Crédits photos", "/credits-photos"],
    ],
  },
] as const;

/** Pied de page : colonnes de liens, réassurance, paiement sécurisé. */
export function SiteFooter() {
  return (
    <footer className="border-t border-foreground/10 bg-secondary/60">
      <div className="container grid gap-12 py-16 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div className="space-y-4">
          <Logo size="size-28" />
          <p className="max-w-xs text-sm text-muted-foreground">
            Des vêtements du quotidien, pensés pour durer. Livraison au Maroc et à l&apos;international.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title} className="space-y-4">
            <p className="eyebrow">{col.title}</p>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {col.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} prefetch={false} className="link-underline hover:text-foreground">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container flex flex-col gap-2 border-t border-foreground/10 py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between">
        <span>
          © {new Date().getFullYear()} {SITE_NAME}. Prix en MAD TTC.
        </span>
        <span className="eyebrow">Paiement sécurisé 3D Secure · Visa · Mastercard · CMI</span>
      </div>
    </footer>
  );
}

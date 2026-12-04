import Link from "next/link";

import { LogoFull } from "@/components/brand/logo";
import { InstagramIcon, WhatsappIcon } from "@/components/icons";
import { PaymentMethods } from "@/components/layout/payment-methods";
import { NewsletterForm } from "@/features/newsletter/newsletter-form";
import { INSTAGRAM_URL, SITE_NAME, formatWhatsapp, whatsappLink } from "@/lib/site";

const LINKS = [
  ["Politique de retour et de remboursement", "/politique-de-retour"],
  ["Livraison", "/aide/livraison"],
  ["Guide des tailles", "/guide-des-tailles"],
  ["Contact", "/contact"],
  ["Conditions générales de vente", "/cgv"],
  ["Mentions légales", "/mentions-legales"],
  ["Confidentialité", "/confidentialite"],
  ["Crédits photos", "/credits-photos"],
] as const;

/** Pied de page (esprit Dawn) : liens, newsletter, moyens de paiement, ©. */
export function SiteFooter({ cashOnDelivery }: { cashOnDelivery: boolean }) {
  return (
    <footer className="mt-16 border-t border-foreground/10 bg-secondary/40">
      <div className="container flex justify-center pt-14">
        <LogoFull className="w-56 md:w-64" />
      </div>
      <div className="container grid gap-12 py-14 md:grid-cols-[1fr_1fr_1.2fr]">
        <div className="space-y-4">
          <h2 className="eyebrow font-sans font-normal">Liens utiles</h2>
          <ul className="space-y-2.5 text-sm text-foreground/75">
            {LINKS.map(([label, href]) => (
              <li key={href}>
                <Link
                  href={href}
                  prefetch={false}
                  className="underline-offset-4 hover:text-foreground hover:underline"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-4">
          <h2 className="eyebrow font-sans font-normal">Nous contacter</h2>
          <ul className="space-y-3 text-sm text-foreground/75">
            <li>
              <a
                href={whatsappLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:text-foreground"
              >
                <WhatsappIcon className="size-4" /> WhatsApp : {formatWhatsapp()}
              </a>
            </li>
            <li>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:text-foreground"
              >
                <InstagramIcon className="size-4" /> Instagram
              </a>
            </li>
          </ul>
        </div>
        <div className="space-y-4">
          <h2 className="eyebrow font-sans font-normal">S&apos;inscrire à nos e-mails</h2>
          <p className="text-sm text-foreground/75">
            Nouveautés, offres et ventes privées en avant-première.
          </p>
          <NewsletterForm />
        </div>
      </div>
      <div className="border-t border-foreground/10">
        <div className="container flex flex-col gap-5 py-8 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <p className="eyebrow text-muted-foreground">Moyens de paiement</p>
            <PaymentMethods cashOnDelivery={cashOnDelivery} />
          </div>
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()}, {SITE_NAME}
          </p>
        </div>
      </div>
    </footer>
  );
}

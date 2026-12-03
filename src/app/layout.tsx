import type { Metadata } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Typographies : Jost (texte, interface) + Cormorant Garamond (titres éditoriaux)
const sans = Jost({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  variable: "--font-sans",
  display: "swap",
});
const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

const siteName = process.env.NEXT_PUBLIC_SITE_NAME ?? "MBE StylishDress";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: siteName, template: `%s | ${siteName}` },
  description:
    "Vêtements du quotidien pour femmes et hommes, en matières naturelles. Livraison au Maroc et à l'international.",
  applicationName: siteName,
  openGraph: { type: "website", locale: "fr_MA", siteName },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // i18n : `lang` deviendra dynamique (fr / ar avec dir="rtl" / en)
    <html lang="fr" className={`${sans.variable} ${display.variable}`}>
      <body className="min-h-screen font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

const siteName = process.env.NEXT_PUBLIC_SITE_NAME ?? "Maison Quotidien";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: siteName, template: `%s | ${siteName}` },
  description: "Vêtements du quotidien pour hommes et femmes. Livraison au Maroc et à l'international.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // i18n : `lang` deviendra dynamique (fr / ar avec dir="rtl" / en)
    <html lang="fr" className={inter.variable}>
      <body className="min-h-screen font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}

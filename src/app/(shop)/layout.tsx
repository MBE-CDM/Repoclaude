import { SiteHeader } from "@/components/layout/site-header";

/** Gabarit du front client (en-tête + pied de page). */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <footer className="border-t py-8 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} {process.env.NEXT_PUBLIC_SITE_NAME ?? "Maison Quotidien"} — Prix en MAD
        TTC
      </footer>
    </div>
  );
}

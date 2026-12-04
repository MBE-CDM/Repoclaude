"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ExternalLink } from "lucide-react";

import { ADMIN_NAV } from "@/components/admin/admin-nav";
import { Logo, LogoMonogram } from "@/components/brand/logo";
import { can, type AppRole } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";

/** Barre latérale du back-office (fixe sur ordinateur, tiroir sur mobile). */
export function AdminSidebar({ role, footer }: { role: AppRole; footer: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => setOpen(false), [pathname]);

  const items = ADMIN_NAV.filter((i) => can(role, i.permission));
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  const nav = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-background/10 px-6">
        <Link href="/admin" aria-label="Tableau de bord">
          <span className="flex items-center gap-3">
            <LogoMonogram light className="w-12" />
            <span className="eyebrow text-background/60">Back-office</span>
          </span>
        </Link>
        <button
          type="button"
          className="lg:hidden"
          onClick={() => setOpen(false)}
          aria-label="Fermer le menu"
        >
          <X className="size-5 stroke-[1.25]" />
        </button>
      </div>
      <nav aria-label="Back-office" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-6">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 text-sm font-light transition-colors",
              isActive(href)
                ? "bg-background/10 text-background"
                : "text-background/60 hover:text-background",
            )}
          >
            <Icon className="size-4 stroke-[1.25]" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
      <div className="space-y-4 border-t border-background/10 p-6">
        <Link
          href="/"
          target="_blank"
          className="eyebrow flex items-center gap-2 text-background/60 hover:text-background"
        >
          Voir la boutique <ExternalLink className="size-3" />
        </Link>
        {footer}
      </div>
    </div>
  );

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-card px-4 lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Ouvrir le menu" aria-expanded={open}>
          <Menu className="size-5 stroke-[1.25]" />
        </button>
        <Logo compact />
      </div>
      {open && (
        <div className="fixed inset-0 z-40 bg-foreground/40 lg:hidden" onClick={() => setOpen(false)} />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-foreground text-background transition-transform duration-300 ease-editorial lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {nav}
      </aside>
    </>
  );
}

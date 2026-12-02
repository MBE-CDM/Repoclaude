"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/compte", label: "Commandes" },
  { href: "/compte/adresses", label: "Adresses" },
  { href: "/compte/profil", label: "Profil" },
];

export function AccountNav() {
  const pathname = usePathname();
  const active = (href: string) =>
    href === "/compte"
      ? pathname === "/compte" || pathname.startsWith("/compte/commandes")
      : pathname.startsWith(href);
  return (
    <nav aria-label="Mon compte" className="flex gap-6 overflow-x-auto border-b border-foreground/10">
      {ITEMS.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={active(i.href) ? "page" : undefined}
          className={cn(
            "eyebrow -mb-px shrink-0 pb-3",
            active(i.href) ? "border-b border-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

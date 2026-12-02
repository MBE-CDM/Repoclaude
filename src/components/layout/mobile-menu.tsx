"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Sheet, SheetContent, SheetDescription, SheetTrigger } from "@/components/ui/sheet";
import { SearchBox } from "@/features/catalog/search-box";

type MenuGroup = { label: string; href: string; categories: { label: string; href: string }[] };

/** Menu mobile plein hauteur : recherche, univers Femme / Homme et leurs catégories. */
export function MobileMenu({
  groups,
  accountHref,
  accountLabel,
}: {
  groups: MenuGroup[];
  accountHref: string;
  accountLabel: string;
}) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  React.useEffect(() => setOpen(false), [pathname]);
  const [tab, setTab] = React.useState(0);
  const group = groups[tab];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" className="flex items-center gap-3 md:hidden" aria-label="Ouvrir le menu">
          <span aria-hidden className="flex w-5 flex-col gap-[5px]">
            <span className="h-px w-full bg-foreground" />
            <span className="h-px w-3/5 bg-foreground" />
          </span>
        </button>
      </SheetTrigger>
      <SheetContent side="left" title="Menu" aria-describedby="menu-desc">
        <SheetDescription id="menu-desc" className="sr-only">
          Navigation de la boutique
        </SheetDescription>
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <SearchBox autoFocus={false} />
          <div className="mt-8 flex gap-6 border-b border-foreground/10" role="tablist">
            {groups.map((g, i) => (
              <button
                key={g.label}
                role="tab"
                aria-selected={i === tab}
                onClick={() => setTab(i)}
                className={`eyebrow -mb-px pb-3 ${i === tab ? "border-b border-foreground" : "text-muted-foreground"}`}
              >
                {g.label}
              </button>
            ))}
          </div>
          {group && (
            <ul className="space-y-4 py-8" role="tabpanel">
              <li>
                <Link href={group.href} className="display text-3xl">
                  Tout voir
                </Link>
              </li>
              {group.categories.map((c) => (
                <li key={c.href}>
                  <Link href={c.href} className="display text-3xl">
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ul className="space-y-4 border-t border-foreground/10 pt-8">
            <li>
              <Link href="/nouveautes" className="eyebrow">
                Nouveautés
              </Link>
            </li>
            <li>
              <Link href="/promotions" className="eyebrow text-accent">
                Promotions
              </Link>
            </li>
            <li>
              <Link href={accountHref} className="eyebrow">
                {accountLabel}
              </Link>
            </li>
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}

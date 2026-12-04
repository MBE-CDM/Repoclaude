"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { MenuIcon } from "@/components/icons";
import { Sheet, SheetContent, SheetDescription, SheetTrigger } from "@/components/ui/sheet";

/** Menu burger mobile : catégories + compte. */
export function MobileMenu({
  items,
  accountHref,
  accountLabel,
}: {
  items: { label: string; href: string }[];
  accountHref: string;
  accountLabel: string;
}) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  React.useEffect(() => setOpen(false), [pathname]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="-ml-2 flex size-10 items-center justify-center md:hidden"
          aria-label="Ouvrir le menu"
        >
          <MenuIcon className="size-6" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" title="Menu" aria-describedby="menu-desc">
        <SheetDescription id="menu-desc" className="sr-only">
          Catégories de la boutique
        </SheetDescription>
        <nav className="flex-1 overflow-y-auto py-2">
          <ul>
            {items.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  className="flex items-center justify-between border-b border-foreground/10 px-6 py-4 font-display text-2xl font-light hover:bg-secondary/60"
                >
                  {i.label}
                  <ChevronRight className="size-4 stroke-[1.25] text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-foreground/10 bg-secondary/60 px-6 py-5">
          <Link href={accountHref} className="text-sm underline underline-offset-4">
            {accountLabel}
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}

import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * Identité MBE StylishDress (logo fourni par la marque, détouré).
 *  - public/brand/mbe-monogram.png        : monogramme MBE (noir + arc olive)
 *  - public/brand/mbe-monogram-light.png  : monogramme sur fond sombre
 *  - public/brand/mbe-wordmark.png        : « MBE STYLISHDRESS »
 *  - public/brand/mbe-logo.png            : logo complet avec signature
 */

/** Logo d'en-tête : monogramme + nom, sur une ligne. */
export function Logo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
  tone?: "dark" | "light";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 sm:gap-3", className)}>
      <Image
        src="/brand/mbe-monogram.png"
        alt=""
        width={456}
        height={327}
        priority
        className={compact ? "h-8 w-auto" : "h-9 w-auto sm:h-11"}
      />
      <Image
        src="/brand/mbe-wordmark.png"
        alt="MBE StylishDress"
        width={1063}
        height={87}
        priority
        className={compact ? "h-[11px] w-auto" : "h-[11px] w-auto sm:h-[14px] md:h-4"}
      />
    </span>
  );
}

/** Logo complet (monogramme, nom, signature) — pied de page, maintenance. */
export function LogoFull({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/mbe-logo.png"
      alt="MBE StylishDress — L'élégance simple, au quotidien."
      width={1063}
      height={573}
      className={cn("h-auto", className)}
    />
  );
}

/** Monogramme seul (fond clair ou sombre). */
export function LogoMonogram({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <Image
      src={light ? "/brand/mbe-monogram-light.png" : "/brand/mbe-monogram.png"}
      alt="MBE StylishDress"
      width={456}
      height={327}
      className={cn("h-auto", className)}
    />
  );
}

/** @deprecated conservé pour compatibilité : utiliser LogoMonogram. */
export const LogoBadge = ({ className }: { className?: string }) => <LogoMonogram className={className} />;

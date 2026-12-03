import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * Emblème MBE StylishDress — badge circulaire de luxe :
 *  - fond noir encre profond (dégradé radial) ;
 *  - « MBE » au centre en capitales à empattements, dorure (dégradé « gold foil ») ;
 *  - « STYLISHDRESS » courbé en haut du cercle, « EST · 2026 » en bas ;
 *  - filets fins concentriques et ornements dorés (losanges, traits).
 * Vectoriel (SVG) : net à toutes les tailles. Les identifiants de dégradés sont
 * uniques par instance (useId) pour pouvoir afficher plusieurs logos sur une page.
 */
export function LogoBadge({ className, title = "MBE StylishDress" }: { className?: string; title?: string }) {
  const uid = useId().replace(/:/g, "");
  const gold = `gold-${uid}`;
  const goldLine = `goldline-${uid}`;
  const ink = `ink-${uid}`;
  const top = `top-${uid}`;
  const bottom = `bottom-${uid}`;
  const serif = "var(--font-display), 'Cormorant Garamond', Georgia, serif";
  const sans = "var(--font-sans), 'Jost', Helvetica, sans-serif";

  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={title} className={cn("shrink-0", className)}>
      <defs>
        {/* Dorure : alternance de tons clairs et profonds pour l'effet « foil » */}
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6E7B0" />
          <stop offset="0.28" stopColor="#D4AF5A" />
          <stop offset="0.5" stopColor="#FBEFC4" />
          <stop offset="0.72" stopColor="#B8892F" />
          <stop offset="1" stopColor="#E9CF84" />
        </linearGradient>
        <linearGradient id={goldLine} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#B8892F" />
          <stop offset="0.5" stopColor="#F6E7B0" />
          <stop offset="1" stopColor="#B8892F" />
        </linearGradient>
        <radialGradient id={ink} cx="0.42" cy="0.36" r="0.75">
          <stop offset="0" stopColor="#2A2622" />
          <stop offset="0.6" stopColor="#171411" />
          <stop offset="1" stopColor="#0B0908" />
        </radialGradient>
        {/* Chemins des textes courbés : arc supérieur (sens horaire) et inférieur */}
        <path id={top} d="M 29 100 A 71 71 0 0 1 171 100" />
        <path id={bottom} d="M 21 100 A 79 79 0 0 0 179 100" />
      </defs>

      {/* Fond et filets concentriques */}
      <circle cx="100" cy="100" r="99" fill={`url(#${ink})`} />
      <circle cx="100" cy="100" r="95" fill="none" stroke={`url(#${gold})`} strokeWidth="1.6" />
      <circle
        cx="100"
        cy="100"
        r="91.5"
        fill="none"
        stroke={`url(#${gold})`}
        strokeWidth="0.5"
        opacity="0.8"
      />
      <circle cx="100" cy="100" r="60" fill="none" stroke={`url(#${gold})`} strokeWidth="0.9" />
      <circle
        cx="100"
        cy="100"
        r="58.5"
        fill="none"
        stroke={`url(#${gold})`}
        strokeWidth="0.4"
        opacity="0.7"
      />

      {/* Textes courbés */}
      <text fill={`url(#${gold})`} fontFamily={sans} fontSize="16.5" letterSpacing="3.6" fontWeight="600">
        <textPath href={`#${top}`} startOffset="50%" textAnchor="middle">
          STYLISHDRESS
        </textPath>
      </text>
      <text fill={`url(#${gold})`} fontFamily={sans} fontSize="11" letterSpacing="3" fontWeight="600">
        <textPath href={`#${bottom}`} startOffset="50%" textAnchor="middle">
          EST · 2026
        </textPath>
      </text>

      {/* Ornements latéraux : losanges à 9 h et 3 h */}
      {[18.5, 181.5].map((x) => (
        <path
          key={x}
          d={`M ${x} 95.5 L ${x + 4.5} 100 L ${x} 104.5 L ${x - 4.5} 100 Z`}
          fill={`url(#${gold})`}
        />
      ))}

      {/* Monogramme central encadré de filets */}
      <path d="M 72 70 H 94 M 106 70 H 128" stroke={`url(#${goldLine})`} strokeWidth="0.8" />
      <path d="M 100 66.5 L 103.5 70 L 100 73.5 L 96.5 70 Z" fill={`url(#${gold})`} />
      <text
        x="101.5"
        y="117"
        textAnchor="middle"
        fill={`url(#${gold})`}
        fontFamily={serif}
        fontSize="50"
        fontWeight="700"
        letterSpacing="3"
      >
        MBE
      </text>
      <path d="M 72 131 H 94 M 106 131 H 128" stroke={`url(#${goldLine})`} strokeWidth="0.8" />
      <circle cx="100" cy="131" r="1.6" fill={`url(#${gold})`} />
    </svg>
  );
}

/**
 * Logo du site (badge). `compact` : version réduite (mobile, back-office).
 * `tone` est conservé pour compatibilité (le badge a ses propres couleurs).
 */
export function Logo({
  className,
  compact = false,
  size,
}: {
  className?: string;
  compact?: boolean;
  tone?: "dark" | "light";
  size?: string;
}) {
  return (
    <span className={cn("inline-flex items-center", className)}>
      <LogoBadge className={size ?? (compact ? "size-12" : "size-[4.5rem]")} />
    </span>
  );
}

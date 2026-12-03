import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * Emblème MBE StylishDress — badge circulaire de luxe :
 *  - fond vert émeraude profond (dégradé radial) ;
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
  const emerald = `emerald-${uid}`;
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
        <radialGradient id={emerald} cx="0.42" cy="0.36" r="0.75">
          <stop offset="0" stopColor="#13704F" />
          <stop offset="0.6" stopColor="#0B4D37" />
          <stop offset="1" stopColor="#06301F" />
        </radialGradient>
        {/* Chemins des textes courbés : arc supérieur (sens horaire) et inférieur */}
        <path id={top} d="M 30 100 A 70 70 0 0 1 170 100" />
        <path id={bottom} d="M 22 100 A 78 78 0 0 0 178 100" />
      </defs>

      {/* Fond et filets concentriques */}
      <circle cx="100" cy="100" r="99" fill={`url(#${emerald})`} />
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
      <circle cx="100" cy="100" r="62" fill="none" stroke={`url(#${gold})`} strokeWidth="0.9" />
      <circle
        cx="100"
        cy="100"
        r="58.5"
        fill="none"
        stroke={`url(#${gold})`}
        strokeWidth="0.4"
        opacity="0.7"
      />

      {/* Couronne de points entre les filets */}
      {Array.from({ length: 72 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        return (
          <circle
            key={i}
            cx={(100 + 93.2 * Math.cos(a)).toFixed(2)}
            cy={(100 + 93.2 * Math.sin(a)).toFixed(2)}
            r="0.45"
            fill="#E9CF84"
            opacity="0.7"
          />
        );
      })}

      {/* Textes courbés */}
      <text fill={`url(#${gold})`} fontFamily={sans} fontSize="13.5" letterSpacing="4.2" fontWeight="500">
        <textPath href={`#${top}`} startOffset="50%" textAnchor="middle">
          STYLISHDRESS
        </textPath>
      </text>
      <text fill={`url(#${gold})`} fontFamily={sans} fontSize="8.5" letterSpacing="3.4">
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
      <path d="M 70 72 H 94 M 106 72 H 130" stroke={`url(#${goldLine})`} strokeWidth="0.8" />
      <path d="M 100 68.5 L 103.5 72 L 100 75.5 L 96.5 72 Z" fill={`url(#${gold})`} />
      <text
        x="101.5"
        y="113"
        textAnchor="middle"
        fill={`url(#${gold})`}
        fontFamily={serif}
        fontSize="40"
        fontWeight="500"
        letterSpacing="5"
      >
        MBE
      </text>
      <path d="M 70 128 H 94 M 106 128 H 130" stroke={`url(#${goldLine})`} strokeWidth="0.8" />
      <circle cx="100" cy="128" r="1.6" fill={`url(#${gold})`} />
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

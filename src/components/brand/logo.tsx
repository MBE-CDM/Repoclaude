import { cn } from "@/lib/utils";

/**
 * Identité MBE StylishDress.
 * Emblème : un cintre dont le crochet devient une silhouette de robe
 * (épaules, taille marquée, jupe évasée), tracé au trait fin.
 * Texte : « MBE » en capitales à empattements, « STYLISHDRESS » en petites capitales espacées.
 */
export function LogoMark({ className, strokeWidth = 1.4 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 48 64"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      {/* crochet du cintre */}
      <path d="M24 13.5V10.2c0-1.4 1.2-2.2 2.4-2.2s2.3.9 2.3 2.2-1 2-2.1 2.4" />
      {/* épaules du cintre */}
      <path d="M24 13.5 8.5 22.5h31L24 13.5Z" />
      {/* corsage */}
      <path d="M17 22.5c1.4 4.6 2.6 8.2 3.6 11.6M31 22.5c-1.4 4.6-2.6 8.2-3.6 11.6" />
      {/* taille */}
      <path d="M20.2 34.6h7.6" />
      {/* jupe évasée, ourlet légèrement ondulé */}
      <path d="M20.6 34.6 11 57.5M27.4 34.6 37 57.5" />
      <path d="M11 57.5c4.3 1.6 8.6 1.6 13 0 4.4-1.6 8.7-1.6 13 0" />
      {/* pli central */}
      <path d="M24 37v18.6" opacity=".45" />
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
  tone = "dark",
}: {
  className?: string;
  compact?: boolean;
  tone?: "dark" | "light";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5",
        tone === "light" ? "text-background" : "text-foreground",
        className,
      )}
    >
      <LogoMark className={compact ? "h-8 w-6" : "h-10 w-7 md:h-12 md:w-9"} />
      <span className="flex flex-col items-start leading-none">
        <span
          className={cn(
            "font-display font-normal tracking-[0.32em]",
            compact ? "text-lg" : "text-xl md:text-[1.7rem]",
          )}
        >
          MBE
        </span>
        <span
          className={cn(
            "mt-1 font-sans font-normal uppercase tracking-[0.42em]",
            compact ? "text-[0.5rem]" : "text-[0.5rem] md:text-[0.6rem]",
          )}
        >
          StylishDress
        </span>
      </span>
      <span className="sr-only">MBE StylishDress</span>
    </span>
  );
}

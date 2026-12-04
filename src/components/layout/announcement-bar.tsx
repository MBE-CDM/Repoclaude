import Link from "next/link";

/** Barre d'annonce (fond noir, texte blanc, centrée). */
export function AnnouncementBar({ minItems }: { minItems: number }) {
  if (minItems <= 0) return null;
  return (
    <div className="bg-foreground text-background">
      <Link href="/homme" className="eyebrow container flex h-10 items-center justify-center">
        <span aria-hidden className="mr-2">
          🚚
        </span>
        LIVRAISON OFFERTE DÈS {minItems} ARTICLES
      </Link>
    </div>
  );
}

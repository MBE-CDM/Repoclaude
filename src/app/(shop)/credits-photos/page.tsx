import { LegalPage } from "@/features/legal/legal-page";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Crédits photos" };
export const dynamic = "force-dynamic";

/** Liste des photographes dont les photos illustrent le catalogue (licence Unsplash). */
export default async function CreditsPage() {
  const images = await prisma.productImage.findMany({
    where: { credit: { not: null }, product: { deletedAt: null } },
    select: { credit: true, creditUrl: true, product: { select: { name: true, slug: true } } },
    orderBy: { credit: "asc" },
  });
  const byAuthor = new Map<string, { url: string | null; products: Map<string, string> }>();
  for (const i of images) {
    const entry = byAuthor.get(i.credit!) ?? { url: i.creditUrl, products: new Map() };
    entry.products.set(i.product.slug, i.product.name);
    byAuthor.set(i.credit!, entry);
  }
  return (
    <LegalPage title="Crédits photos">
      <p>
        Certaines photos du catalogue proviennent de{" "}
        <a
          href="https://unsplash.com/?utm_source=mbe_stylishdress&utm_medium=referral"
          target="_blank"
          rel="noopener noreferrer"
        >
          Unsplash
        </a>{" "}
        (licence Unsplash). Merci aux photographes :
      </p>
      <ul>
        {[...byAuthor.entries()].map(([name, { url, products }]) => (
          <li key={name}>
            <a href={url ?? "#"} target="_blank" rel="noopener noreferrer">
              {name}
            </a>{" "}
            — {[...products.values()].join(", ")}
          </li>
        ))}
      </ul>
    </LegalPage>
  );
}

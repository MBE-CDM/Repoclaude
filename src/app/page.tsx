import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/money";
import { Button } from "@/components/ui/button";

// Page provisoire (étape 1) : vérifie la connexion BDD. Remplacée à l'étape 4.
export const dynamic = "force-dynamic";

export default async function Home() {
  const [products, categories] = await Promise.all([
    prisma.product.count(),
    prisma.category.findMany({ orderBy: { position: "asc" } }),
  ]);
  const cheapest = await prisma.product.findFirst({ orderBy: { price: "asc" } });

  return (
    <main className="container flex min-h-screen flex-col items-start justify-center gap-6 py-16">
      <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
        Étape 1 — Initialisation
      </span>
      <h1 className="text-4xl font-semibold tracking-tight">Maison Quotidien</h1>
      <p className="text-muted-foreground">
        Base de données connectée : {products} produits, {categories.length} catégories
        {cheapest && <> — à partir de {formatPrice(cheapest.price)}</>}.
      </p>
      <ul className="flex flex-wrap gap-2 text-sm">
        {categories.map((c) => (
          <li key={c.id} className="rounded-md border px-3 py-1">
            {c.gender === "HOMME" ? "Homme" : "Femme"} · {c.name}
          </li>
        ))}
      </ul>
      <Button asChild>
        <Link href="/">Le catalogue arrive à l&apos;étape 4</Link>
      </Button>
    </main>
  );
}

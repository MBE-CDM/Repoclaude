import Image from "next/image";
import { skipOptimization } from "@/lib/images";
import Link from "next/link";
import { Plus } from "lucide-react";

import { FilterBar } from "@/components/admin/filter-bar";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Pagination, parsePage } from "@/components/admin/pagination";
import { Price } from "@/components/shop/price";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProductActiveToggle, ProductRowActions } from "@/features/products/components/product-row-actions";
import { getCategoryOptions, listAdminProducts } from "@/features/products/queries";
import { requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Produits" };
export const dynamic = "force-dynamic";

type SP = { q?: string; category?: string; status?: string; stock?: string; promo?: string; page?: string };

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  await requireStaff("products:manage");
  const page = parsePage(searchParams.page);
  const [{ products, total, pageCount }, categories] = await Promise.all([
    listAdminProducts({ ...searchParams, page }),
    getCategoryOptions(),
  ]);
  const archived = searchParams.status === "archive";

  return (
    <>
      <PageHeader
        title="Produits"
        description="Catalogue, prix, images, variantes et stock."
        actions={
          <Button asChild>
            <Link href="/admin/produits/nouveau">
              <Plus /> Nouveau produit
            </Link>
          </Button>
        }
      />
      <Panel>
        <FilterBar
          placeholder="Nom, slug ou SKU…"
          filters={[
            { name: "category", label: "Catégorie", options: categories },
            {
              name: "status",
              label: "Statut",
              options: [
                { value: "actif", label: "En ligne" },
                { value: "inactif", label: "Masqués" },
                { value: "archive", label: "Archivés" },
              ],
            },
            {
              name: "stock",
              label: "Stock",
              options: [
                { value: "rupture", label: "En rupture" },
                { value: "faible", label: "Stock faible (≤ 3)" },
              ],
            },
            { name: "promo", label: "Promotion", options: [{ value: "oui", label: "En promotion" }] },
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">
                <span className="sr-only">Image</span>
              </TableHead>
              <TableHead>Produit</TableHead>
              <TableHead>Prix</TableHead>
              <TableHead>Stock</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((p) => {
              const stock = p.variants.reduce((s, v) => s + v.stock, 0);
              const out = p.variants.filter((v) => v.stock === 0).length;
              const img = p.images[0];
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="relative aspect-[4/5] w-12 bg-secondary">
                      {img && (
                        <Image
                          src={img.url}
                          alt=""
                          fill
                          sizes="48px"
                          unoptimized={skipOptimization(img.url)}
                          className="object-cover"
                        />
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {archived ? (
                      <span>{p.name}</span>
                    ) : (
                      <Link href={`/admin/produits/${p.id}`} className="link-underline">
                        {p.name}
                      </Link>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {p.category.gender === "HOMME"
                        ? "Homme"
                        : p.category.gender === "FEMME"
                          ? "Femme"
                          : "Unisexe"}{" "}
                      · {p.category.name} · {p.variants.length} variante(s)
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Price price={p.price} salePrice={p.salePrice} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {stock === 0 ? (
                      <Badge variant="accent">Rupture</Badge>
                    ) : (
                      <span className="tabular-nums">
                        {stock}
                        {out > 0 && (
                          <span className="text-xs text-accent"> · {out} taille(s) épuisée(s)</span>
                        )}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {archived ? (
                      <Badge variant="muted">Archivé</Badge>
                    ) : (
                      <div className="flex flex-col items-start gap-1.5">
                        <ProductActiveToggle id={p.id} active={p.active} />
                        {p.featured && <Badge variant="outline">Mis en avant</Badge>}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>{!archived && <ProductRowActions id={p.id} name={p.name} />}</TableCell>
                </TableRow>
              );
            })}
            {products.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                  Aucun produit ne correspond à ces critères.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <Pagination
          page={page}
          pageCount={pageCount}
          total={total}
          searchParams={searchParams}
          basePath="/admin/produits"
        />
      </Panel>
    </>
  );
}

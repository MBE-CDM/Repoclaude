import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { ProductForm } from "@/features/products/components/product-form";
import { getAdminProduct, getCategoryOptions } from "@/features/products/queries";
import { requireStaff } from "@/lib/auth/guards";
import { centsToInput } from "@/lib/validation/money";

export const metadata = { title: "Modifier le produit" };
export const dynamic = "force-dynamic";

export default async function EditProductPage({ params }: { params: { id: string } }) {
  await requireStaff("products:manage");
  const [product, categories] = await Promise.all([getAdminProduct(params.id), getCategoryOptions()]);
  if (!product) notFound();

  return (
    <>
      <PageHeader
        title={product.name}
        back={{ href: "/admin/produits", label: "Produits" }}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/produit/${product.slug}`} target="_blank">
              Voir en boutique <ExternalLink />
            </Link>
          </Button>
        }
      />
      <ProductForm
        key={product.updatedAt.toISOString()}
        categories={categories}
        initial={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          description: product.description,
          price: centsToInput(product.price),
          salePrice: centsToInput(product.salePrice),
          categoryId: product.categoryId,
          active: product.active,
          featured: product.featured,
          images: product.images.map((i) => ({ url: i.url, alt: i.alt })),
          variants: product.variants.map((v) => ({
            id: v.id,
            size: v.size,
            color: v.color,
            colorHex: v.colorHex ?? "",
            sku: v.sku,
            stock: String(v.stock),
          })),
        }}
      />
    </>
  );
}

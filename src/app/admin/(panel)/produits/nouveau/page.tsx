import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/features/products/components/product-form";
import { getCategoryOptions } from "@/features/products/queries";
import { requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Nouveau produit" };

export default async function NewProductPage() {
  await requireStaff("products:manage");
  const categories = await getCategoryOptions();
  return (
    <>
      <PageHeader title="Nouveau produit" back={{ href: "/admin/produits", label: "Produits" }} />
      <ProductForm
        categories={categories}
        initial={{
          name: "",
          slug: "",
          description: "",
          price: "",
          salePrice: "",
          categoryId: "",
          active: true,
          featured: false,
          images: [],
          variants: [],
        }}
      />
    </>
  );
}

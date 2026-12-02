import { CartPage } from "@/features/cart/cart-page";

export const metadata = { title: "Panier", robots: { index: false } };
export const dynamic = "force-dynamic";

export default function Page() {
  return <CartPage />;
}

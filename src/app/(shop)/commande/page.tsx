import { redirect } from "next/navigation";

import { CheckoutForm } from "@/features/checkout/checkout-form";
import { getCartView } from "@/features/cart/server";
import { cmiStoreType } from "@/features/payment";
import { getSettings } from "@/features/settings/queries";
import { getCurrentUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Commande", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Page de commande unique (invité ou client connecté). */
export default async function CheckoutPage() {
  const cart = await getCartView();
  if (cart.count === 0 || cart.lines.some((l) => !l.available)) redirect("/panier");

  const user = await getCurrentUser();
  const account =
    user?.role === "CLIENT"
      ? await prisma.user.findUnique({
          where: { id: user.id },
          include: { addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }], take: 1 } },
        })
      : null;
  const a = account?.addresses[0];

  return (
    <div className="container pb-32 pt-10 md:pt-14 lg:pb-16">
      <h1 className="mb-10 text-3xl font-normal md:text-[2.5rem]">Commande</h1>
      <CheckoutForm
        defaults={{
          email: account?.email ?? "",
          phone: a?.phone ?? account?.phone ?? "",
          fullName: a?.fullName ?? (account ? `${account.firstName} ${account.lastName}` : ""),
          line1: a?.line1 ?? "",
          line2: a?.line2 ?? "",
          city: a?.city ?? "",
          postalCode: a?.postalCode ?? "",
          country: a?.country ?? "MA",
          loggedIn: !!account,
          cashOnDelivery: (await getSettings()).cashOnDelivery,
          cardForm: cmiStoreType() === "3D_PAY",
        }}
      />
    </div>
  );
}

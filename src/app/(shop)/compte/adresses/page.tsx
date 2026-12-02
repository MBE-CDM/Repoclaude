import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AddressDialog, DeleteAddressButton } from "@/features/account/address-components";
import { countryName } from "@/features/checkout/countries";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AddressesPage() {
  const user = await requireUser("/compte/adresses");
  const addresses = await prisma.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  const empty = {
    label: "",
    fullName: `${user.firstName} ${user.lastName}`,
    phone: "",
    line1: "",
    line2: "",
    city: "",
    postalCode: "",
    country: "MA",
    isDefault: addresses.length === 0,
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {addresses.map((a) => (
          <div key={a.id} className="flex flex-col gap-4 bg-card p-6 text-sm">
            <p className="eyebrow">
              {a.label ?? "Adresse"}{" "}
              {a.isDefault && <span className="text-muted-foreground">· par défaut</span>}
            </p>
            <address className="flex-1 not-italic text-muted-foreground">
              {a.fullName}
              <br />
              {a.line1}
              <br />
              {a.line2 && (
                <>
                  {a.line2}
                  <br />
                </>
              )}
              {a.postalCode} {a.city}
              <br />
              {countryName(a.country)}
              {a.phone && (
                <>
                  <br />
                  {a.phone}
                </>
              )}
            </address>
            <div className="flex gap-4">
              <AddressDialog
                initial={{
                  id: a.id,
                  label: a.label ?? "",
                  fullName: a.fullName,
                  phone: a.phone ?? "",
                  line1: a.line1,
                  line2: a.line2 ?? "",
                  city: a.city,
                  postalCode: a.postalCode,
                  country: a.country,
                  isDefault: a.isDefault,
                }}
                trigger={
                  <Button variant="link" size="sm" className="eyebrow">
                    Modifier
                  </Button>
                }
              />
              <DeleteAddressButton id={a.id} />
            </div>
          </div>
        ))}
      </div>
      <AddressDialog
        initial={empty}
        trigger={
          <Button variant="outline">
            <Plus /> Ajouter une adresse
          </Button>
        }
      />
    </div>
  );
}

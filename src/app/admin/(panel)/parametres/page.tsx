import { PageHeader } from "@/components/admin/page-header";
import { SettingsForm } from "@/features/settings/settings-form";
import { getSettings } from "@/features/settings/queries";
import { requireStaff } from "@/lib/auth/guards";
import { centsToInput } from "@/lib/validation/money";

export const metadata = { title: "Paramètres" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireStaff("settings:manage");
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Paramètres" description="Maintenance du site et règles de livraison." />
      <SettingsForm
        initial={{
          maintenanceMode: s.maintenanceMode,
          maintenanceMessage: s.maintenanceMessage,
          shippingFee: centsToInput(s.shippingFee),
          freeShippingThreshold: centsToInput(s.freeShippingThreshold),
          freeShippingMinItems: String(s.freeShippingMinItems),
          cashOnDelivery: s.cashOnDelivery,
        }}
      />
    </>
  );
}

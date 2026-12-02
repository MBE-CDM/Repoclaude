import { MaintenancePage } from "@/components/layout/maintenance-page";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { getSettings } from "@/features/settings/queries";
import { getCurrentUser } from "@/lib/auth/guards";
import { isStaff } from "@/lib/auth/permissions";

/**
 * Gabarit du front client. En mode maintenance, les visiteurs voient la page
 * de maintenance ; l'équipe connectée (ADMIN/MANAGER) voit la boutique avec un bandeau.
 */
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const [settings, user] = await Promise.all([getSettings(), getCurrentUser()]);
  const staff = isStaff(user?.role);

  if (settings.maintenanceMode && !staff) return <MaintenancePage message={settings.maintenanceMessage} />;

  return (
    <div className="flex min-h-screen flex-col">
      {settings.maintenanceMode && (
        <div className="eyebrow bg-accent px-4 py-2 text-center text-accent-foreground">
          Mode maintenance actif — seuls les membres de l&apos;équipe voient la boutique
        </div>
      )}
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}

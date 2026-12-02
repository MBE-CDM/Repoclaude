import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { logoutAction } from "@/features/auth/actions";
import { requireStaff } from "@/lib/auth/guards";

const ROLE_LABEL = { ADMIN: "Administrateur", MANAGER: "Manager", CLIENT: "Client" } as const;

/** Gabarit du back-office : barre latérale + zone de contenu. */
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <div className="min-h-screen lg:pl-64">
      <AdminSidebar
        role={user.role}
        footer={
          <div className="space-y-3">
            <div className="min-w-0 text-sm">
              <p className="truncate">
                {user.firstName} {user.lastName}
              </p>
              <p className="eyebrow text-background/50">{ROLE_LABEL[user.role]}</p>
            </div>
            <form action={logoutAction}>
              <input type="hidden" name="redirectTo" value="/admin/login" />
              <button type="submit" className="eyebrow text-background/60 hover:text-background">
                Déconnexion
              </button>
            </form>
          </div>
        }
      />
      <main className="mx-auto max-w-[1400px] p-4 md:p-8 lg:p-10">{children}</main>
    </div>
  );
}

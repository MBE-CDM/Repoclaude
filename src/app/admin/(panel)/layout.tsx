import { LogoutButton } from "@/features/auth/components/logout-button";
import { requireStaff } from "@/lib/auth/guards";

/** Gabarit du back-office — provisoire (barre latérale complète à l'étape 3). */
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-14 items-center justify-between border-b bg-background px-4">
        <span className="font-semibold">Back-office</span>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">
            {user.firstName} · <span className="font-medium text-foreground">{user.role}</span>
          </span>
          <LogoutButton redirectTo="/admin/login" />
        </div>
      </header>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}

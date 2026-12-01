import { Alert } from "@/components/ui/alert";
import { authErrorMessage } from "@/features/auth/messages";
import { requireStaff } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";

export const metadata = { title: "Tableau de bord" };

/** Tableau de bord — provisoire (étape 3). Affiche les droits du rôle connecté. */
export default async function AdminDashboardPage({ searchParams }: { searchParams: { error?: string } }) {
  const user = await requireStaff("dashboard:view");
  const error = authErrorMessage(searchParams.error);
  const sections = [
    ["Produits", can(user.role, "products:manage")],
    ["Catégories", can(user.role, "categories:manage")],
    ["Promotions", can(user.role, "promotions:manage")],
    ["Commandes", can(user.role, "orders:manage")],
    ["Clients", can(user.role, "customers:view")],
    ["Utilisateurs", can(user.role, "users:manage")],
    ["Paramètres", can(user.role, "settings:manage")],
  ] as const;

  return (
    <div className="max-w-2xl space-y-6">
      {error && <Alert variant="error">{error}</Alert>}
      <h1 className="text-2xl font-semibold tracking-tight">Tableau de bord</h1>
      <p className="text-muted-foreground">
        Le tableau de bord complet arrive à l&apos;étape 3. Accès de votre rôle :
      </p>
      <ul className="divide-y rounded-lg border bg-background">
        {sections.map(([label, allowed]) => (
          <li key={label} className="flex justify-between px-4 py-3 text-sm">
            <span>{label}</span>
            <span className={allowed ? "text-success" : "text-muted-foreground"}>
              {allowed ? "Autorisé" : "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

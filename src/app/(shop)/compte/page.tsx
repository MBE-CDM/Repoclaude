import type { Metadata } from "next";

import { LogoutButton } from "@/features/auth/components/logout-button";
import { requireUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Mon compte", robots: { index: false } };

/** Espace client — version provisoire (complété à l'étape 6). */
export default async function AccountPage() {
  const user = await requireUser("/compte");
  return (
    <div className="container max-w-3xl space-y-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Bonjour {user.firstName}</h1>
          <p className="text-sm text-muted-foreground">{user.email}</p>
        </div>
        <LogoutButton />
      </div>
      <p className="text-muted-foreground">
        Profil, adresses et suivi des commandes arrivent à l&apos;étape 6.
      </p>
    </div>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";

import { AuthShell } from "@/components/layout/auth-shell";
import { RegisterForm } from "@/features/auth/components/register-form";
import { getCurrentUser } from "@/lib/auth/guards";
import { safeCallbackUrl } from "@/lib/security/request";

export const metadata: Metadata = { title: "Créer un compte", robots: { index: false } };

export default async function RegisterPage({ searchParams }: { searchParams: { callbackUrl?: string } }) {
  if (await getCurrentUser()) redirect("/compte");
  const callbackUrl = safeCallbackUrl(searchParams.callbackUrl, "/compte");
  return (
    <AuthShell
      title="Créer un compte"
      description="Suivez vos commandes et enregistrez vos adresses."
      footer={
        <>
          Déjà inscrit ?{" "}
          <Link
            href={`/connexion?callbackUrl=${encodeURIComponent(callbackUrl)}`}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Se connecter
          </Link>
        </>
      }
    >
      <RegisterForm callbackUrl={callbackUrl} />
    </AuthShell>
  );
}

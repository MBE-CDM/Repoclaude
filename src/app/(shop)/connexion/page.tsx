import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";

import { AuthShell } from "@/components/layout/auth-shell";
import { LoginForm } from "@/features/auth/components/login-form";
import { authErrorMessage } from "@/features/auth/messages";
import { getCurrentUser } from "@/lib/auth/guards";
import { safeCallbackUrl } from "@/lib/security/request";

export const metadata: Metadata = { title: "Connexion", robots: { index: false } };

type Props = { searchParams: { callbackUrl?: string; code?: string; error?: string } };

export default async function LoginPage({ searchParams }: Props) {
  if (await getCurrentUser()) redirect("/compte");
  const callbackUrl = safeCallbackUrl(searchParams.callbackUrl, "/compte");
  // Erreur éventuellement transmise par Auth.js dans l'URL (?error=...&code=...)
  const initialMessage = searchParams.error ? authErrorMessage(searchParams.code ?? "default") : null;
  const registerHref = `/inscription?callbackUrl=${encodeURIComponent(callbackUrl)}`;

  return (
    <AuthShell
      title="Connexion"
      description="Accédez à votre compte et à vos commandes."
      footer={
        <>
          Pas encore de compte ?{" "}
          <Link href={registerHref} className="text-foreground underline underline-offset-4">
            Créer un compte
          </Link>
          <p className="mt-2">Vous pouvez aussi commander sans compte, directement depuis le panier.</p>
        </>
      }
    >
      <LoginForm callbackUrl={callbackUrl} initialMessage={initialMessage} />
    </AuthShell>
  );
}

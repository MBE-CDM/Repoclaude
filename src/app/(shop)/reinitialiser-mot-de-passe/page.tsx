import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/layout/auth-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { isResetTokenValid } from "@/features/auth/password-reset";

export const metadata: Metadata = { title: "Nouveau mot de passe", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: { token?: string } }) {
  const token = searchParams.token ?? "";
  const valid = token.length >= 32 && token.length <= 128 && (await isResetTokenValid(token));

  return (
    <AuthShell title="Nouveau mot de passe">
      {valid ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-4">
          <Alert variant="error">Ce lien est invalide ou a expiré.</Alert>
          <Button asChild className="w-full" size="lg">
            <Link href="/mot-de-passe-oublie">Faire une nouvelle demande</Link>
          </Button>
        </div>
      )}
    </AuthShell>
  );
}

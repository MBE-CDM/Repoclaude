import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "@/features/auth/components/login-form";
import { authErrorMessage } from "@/features/auth/messages";
import { getCurrentUser } from "@/lib/auth/guards";
import { safeCallbackUrl } from "@/lib/security/request";

export const metadata: Metadata = { title: "Connexion" };

type Props = { searchParams: { callbackUrl?: string; error?: string; code?: string } };

/** Connexion séparée du back-office : refuse les comptes CLIENT. */
export default async function AdminLoginPage({ searchParams }: Props) {
  const user = await getCurrentUser();
  if (user && (user.role === "ADMIN" || user.role === "MANAGER")) redirect("/admin");
  const callbackUrl = safeCallbackUrl(searchParams.callbackUrl, "/admin");
  const initialMessage = authErrorMessage(searchParams.code ?? searchParams.error);

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Lock className="size-5" aria-hidden />
          </div>
          <CardTitle className="text-xl">Back-office</CardTitle>
          <CardDescription>Espace réservé à l&apos;équipe de la boutique.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm scope="admin" callbackUrl={callbackUrl} initialMessage={initialMessage} />
        </CardContent>
      </Card>
    </div>
  );
}

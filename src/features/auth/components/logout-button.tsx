import { LogOut } from "lucide-react";

import { SubmitButton } from "@/components/forms/submit-button";
import { logoutAction } from "@/features/auth/actions";

/** Bouton de déconnexion (formulaire + Server Action, protégé CSRF). */
export function LogoutButton({
  redirectTo = "/",
  label = "Se déconnecter",
}: {
  redirectTo?: string;
  label?: string;
}) {
  return (
    <form action={logoutAction}>
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <SubmitButton variant="outline" size="sm">
        <LogOut aria-hidden />
        {label}
      </SubmitButton>
    </form>
  );
}

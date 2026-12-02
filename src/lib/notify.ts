import { toast } from "sonner";

import { type ActionResult } from "@/lib/action-result";

/** Affiche le résultat d'une action serveur en notification toast (côté client). */
export function notify(result: ActionResult<unknown>): void {
  if (!result.message) return;
  if (result.ok) toast.success(result.message);
  else toast.error(result.message);
}

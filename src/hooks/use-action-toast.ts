"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { type ActionResult } from "@/lib/action-result";

/** Affiche une notification toast à chaque nouveau résultat d'action. */
export function useActionToast(state: ActionResult<unknown> | undefined | null) {
  const last = useRef(state);
  useEffect(() => {
    if (!state || state === last.current) return;
    last.current = state;
    if (!state.message) return;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);
}

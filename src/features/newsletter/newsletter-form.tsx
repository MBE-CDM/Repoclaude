"use client";

import { useFormState, useFormStatus } from "react-dom";
import { ArrowRight, Loader2 } from "lucide-react";

import { subscribeNewsletterAction } from "@/features/newsletter/actions";
import { type ActionResult } from "@/lib/action-result";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label="S'inscrire"
      className="absolute right-0 top-0 flex h-full w-12 items-center justify-center disabled:opacity-50"
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4 stroke-[1.5]" />}
    </button>
  );
}

/** Champ email + bouton (pied de page). */
export function NewsletterForm() {
  const [state, action] = useFormState<ActionResult, FormData>(subscribeNewsletterAction, { ok: false });
  if (state.ok)
    return (
      <p className="text-sm" role="status">
        {state.message}
      </p>
    );
  return (
    <form action={action} className="space-y-2">
      <div className="relative max-w-sm">
        <label htmlFor="newsletter-email" className="sr-only">
          Adresse e-mail
        </label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="Adresse e-mail"
          className="h-12 w-full border border-foreground/40 bg-transparent pl-4 pr-12 text-sm focus-visible:border-foreground focus-visible:outline-none"
        />
        <Submit />
      </div>
      {state.message && <p className="text-sm text-destructive">{state.message}</p>}
    </form>
  );
}

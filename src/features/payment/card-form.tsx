"use client";

import * as React from "react";
import { Lock, ShieldCheck } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type CardErrors,
  type CardInput,
  cardBrand,
  cmiCardFields,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  validateCard,
} from "@/features/payment/card";

/**
 * Formulaire carte bancaire « standard ».
 * ⚠ Sécurité : les champs n'ont volontairement AUCUN attribut `name` — ils ne
 * peuvent donc pas être envoyés à notre serveur. Les valeurs restent dans le
 * navigateur et sont ajoutées au POST destiné au CMI (cf. redirectToGateway).
 */
export function useCardForm() {
  const [card, setCard] = React.useState<CardInput>({ holder: "", number: "", expiry: "", cvc: "" });
  const [errors, setErrors] = React.useState<CardErrors>({});
  return {
    card,
    errors,
    setField: (k: keyof CardInput, v: string) => {
      setCard((c) => ({ ...c, [k]: v }));
      setErrors((e) => ({ ...e, [k]: undefined }));
    },
    /** Valide ; renvoie les champs pour le CMI, ou null (erreurs affichées). */
    validate: (): Record<string, string> | null => {
      const e = validateCard(card);
      setErrors(e);
      if (Object.keys(e).length) {
        document.getElementById(`card-${Object.keys(e)[0]}`)?.focus();
        return null;
      }
      return cmiCardFields(card);
    },
  };
}

export type CardFormState = ReturnType<typeof useCardForm>;

const BRAND_LABEL = { visa: "VISA", mastercard: "Mastercard", autre: "" } as const;

function Field({
  id,
  label,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative mt-2">{children}</div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function CardForm({ state }: { state: CardFormState }) {
  const { card, errors, setField } = state;
  const brand = cardBrand(card.number);
  const aria = (k: keyof CardInput) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `card-${k}-error` : undefined,
  });

  return (
    <div className="space-y-6 border border-foreground/20 bg-card p-5 md:p-6" data-testid="card-form">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm">
          <Lock className="size-4 stroke-[1.5]" aria-hidden /> Paiement sécurisé
        </p>
        <ul className="flex gap-1.5" aria-label="Cartes acceptées">
          {["VISA", "Mastercard", "CMI"].map((b) => (
            <li
              key={b}
              className={`flex h-6 items-center border px-1.5 text-[0.625rem] font-medium tracking-wide transition-opacity ${
                BRAND_LABEL[brand] && BRAND_LABEL[brand] !== b ? "opacity-30" : ""
              } border-foreground/20`}
            >
              {b}
            </li>
          ))}
        </ul>
      </div>

      <Field id="card-number" label="Numéro de carte" error={errors.number}>
        <Input
          id="card-number"
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder="1234 5678 9012 3456"
          value={formatCardNumber(card.number)}
          onChange={(e) => setField("number", digitsOnly(e.target.value).slice(0, 19))}
          className="pr-24 font-normal tracking-wider tabular-nums"
          {...aria("number")}
        />
        {BRAND_LABEL[brand] && (
          <span className="eyebrow pointer-events-none absolute inset-y-0 right-0 flex items-center text-muted-foreground">
            {BRAND_LABEL[brand]}
          </span>
        )}
      </Field>

      <div className="grid grid-cols-2 gap-6">
        <Field id="card-expiry" label="Expiration" error={errors.expiry}>
          <Input
            id="card-expiry"
            inputMode="numeric"
            autoComplete="cc-exp"
            placeholder="MM / AA"
            value={formatExpiry(card.expiry)}
            onChange={(e) => setField("expiry", digitsOnly(e.target.value).slice(0, 4))}
            className="font-normal tabular-nums"
            {...aria("expiry")}
          />
        </Field>
        <Field id="card-cvc" label="CVV" error={errors.cvc}>
          <Input
            id="card-cvc"
            inputMode="numeric"
            autoComplete="cc-csc"
            placeholder="3 chiffres au dos"
            type="password"
            value={card.cvc}
            onChange={(e) => setField("cvc", digitsOnly(e.target.value).slice(0, 4))}
            className="font-normal tabular-nums"
            {...aria("cvc")}
          />
        </Field>
      </div>

      <Field id="card-holder" label="Titulaire de la carte" error={errors.holder}>
        <Input
          id="card-holder"
          autoComplete="cc-name"
          placeholder="Nom tel qu'il figure sur la carte"
          value={card.holder}
          onChange={(e) => setField("holder", e.target.value.toUpperCase().slice(0, 60))}
          className="font-normal uppercase"
          {...aria("holder")}
        />
      </Field>

      <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-px size-4 shrink-0 stroke-[1.5]" aria-hidden />
        Vos données bancaires sont transmises directement et de façon chiffrée au Centre Monétique
        Interbancaire (CMI). Elles ne sont ni reçues ni enregistrées par notre boutique. Votre banque
        vous demandera ensuite de confirmer le paiement (3D Secure : code reçu par SMS ou application).
      </p>
    </div>
  );
}

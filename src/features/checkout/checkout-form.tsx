"use client";

import * as React from "react";
import { sizeLabel } from "@/lib/sizes";
import { skipOptimization } from "@/lib/images";
import Image from "next/image";
import Link from "next/link";
import { Banknote, CreditCard, Gift, Lock } from "lucide-react";
import { toast } from "sonner";

import { FormField } from "@/components/forms/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { useCart } from "@/features/cart/cart-context";
import { placeOrderAction } from "@/features/checkout/actions";
import { COUNTRY_OPTIONS } from "@/features/checkout/countries";
import { redirectToGateway } from "@/features/checkout/redirect-to-gateway";
import { CardForm, useCardForm } from "@/features/payment/card-form";
import { formatPrice, vatFromTTC } from "@/lib/money";

export type CheckoutDefaults = {
  email: string;
  phone: string;
  fullName: string;
  line1: string;
  line2: string;
  city: string;
  postalCode: string;
  country: string;
  loggedIn: boolean;
  cashOnDelivery: boolean;
  /** Formulaire carte sur la page (modèle CMI 3D_PAY) plutôt que page hébergée. */
  cardForm: boolean;
};

/** Page de commande unique : coordonnées, livraison, paiement, récapitulatif. */
export function CheckoutForm({ defaults }: { defaults: CheckoutDefaults }) {
  const { cart } = useCart();
  const [method, setMethod] = React.useState<"CARTE" | "LIVRAISON">(
    defaults.cashOnDelivery ? "LIVRAISON" : "CARTE",
  );
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [message, setMessage] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const cardState = useCardForm();
  const onSiteCard = method === "CARTE" && defaults.cardForm;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "");
    // Carte vérifiée AVANT de créer la commande (numéro, date, CVV).
    const cardFields = onSiteCard ? cardState.validate() : {};
    if (!cardFields) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const result = await placeOrderAction({
        email: get("email"),
        phone: get("phone"),
        fullName: get("fullName"),
        line1: get("line1"),
        line2: get("line2"),
        city: get("city"),
        postalCode: get("postalCode"),
        country: get("country") as never,
        saveAddress: fd.get("saveAddress") === "on",
        acceptTerms: (fd.get("acceptTerms") === "on") as true,
        paymentMethod: method,
        giftPackaging: fd.get("giftPackaging") === "on",
      });
      setErrors(result.fieldErrors ?? {});
      if (!result.ok || !result.data) {
        setMessage(result.message ?? "Impossible de valider la commande.");
        setSubmitting(false);
        document
          .querySelector("[aria-invalid=true], [role=alert]")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      // le bouton reste en chargement pendant la redirection
      if (result.data.kind === "gateway")
        redirectToGateway(result.data.form, result.data.form.collectsCard ? cardFields : {});
      else window.location.assign(result.data.url); // rechargement complet : panier vidé partout
    } catch {
      toast.error("Connexion interrompue. Réessayez.");
      setSubmitting(false);
    }
  }

  const e = errors;
  return (
    <form onSubmit={submit} noValidate className="grid gap-12 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
      <div className="space-y-10">
        {message && <Alert variant="error">{message}</Alert>}
        <section className="space-y-6">
          <h2 className="eyebrow">1. Coordonnées</h2>
          {!defaults.loggedIn && (
            <p className="text-sm text-muted-foreground">
              Commande sans compte.{" "}
              <Link
                href="/connexion?callbackUrl=%2Fcommande"
                className="text-foreground underline underline-offset-4"
              >
                Déjà client ? Se connecter
              </Link>
            </p>
          )}
          <div className="grid gap-6 sm:grid-cols-2">
            <FormField
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              defaultValue={defaults.email}
              errors={e.email}
              required
            />
            <FormField
              label="Téléphone"
              name="phone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              defaultValue={defaults.phone}
              placeholder="+212 6 12 34 56 78"
              hint="Pour le livreur."
              errors={e.phone}
              required
            />
          </div>
        </section>

        <section className="space-y-6">
          <h2 className="eyebrow">2. Livraison</h2>
          <FormField
            label="Nom complet"
            name="fullName"
            autoComplete="name"
            defaultValue={defaults.fullName}
            errors={e.fullName}
            required
          />
          <FormField
            label="Adresse"
            name="line1"
            autoComplete="address-line1"
            defaultValue={defaults.line1}
            errors={e.line1}
            required
          />
          <FormField
            label="Complément (facultatif)"
            name="line2"
            autoComplete="address-line2"
            defaultValue={defaults.line2}
            errors={e.line2}
          />
          <div className="grid gap-6 sm:grid-cols-3">
            <FormField
              label="Code postal"
              name="postalCode"
              autoComplete="postal-code"
              defaultValue={defaults.postalCode}
              errors={e.postalCode}
              required
            />
            <FormField
              label="Ville"
              name="city"
              autoComplete="address-level2"
              defaultValue={defaults.city}
              errors={e.city}
              required
              className="sm:col-span-2"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="country">Pays</Label>
            <NativeSelect id="country" name="country" defaultValue={defaults.country} autoComplete="country">
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            {e.country && <p className="text-sm text-destructive">{e.country[0]}</p>}
          </div>
          {defaults.loggedIn && (
            <CheckboxField
              name="saveAddress"
              label="Enregistrer cette adresse dans mon compte"
              defaultChecked
            />
          )}
        </section>

        <section className="space-y-4">
          <h2 className="eyebrow">3. Paiement</h2>
          <div className="grid gap-3" role="radiogroup" aria-label="Mode de paiement">
            {[
              ...(defaults.cashOnDelivery
                ? [
                    {
                      value: "LIVRAISON" as const,
                      icon: Banknote,
                      title: "Paiement à la livraison",
                      hint: "Vous payez en espèces au livreur, à la réception.",
                    },
                  ]
                : []),
              {
                value: "CARTE" as const,
                icon: CreditCard,
                title: "Carte bancaire",
                hint: "Visa, Mastercard, cartes marocaines (CMI) — paiement sécurisé 3D Secure.",
              },
            ].map((m) => (
              <label
                key={m.value}
                className={`flex cursor-pointer items-start gap-3 border p-4 transition-colors ${
                  method === m.value ? "border-foreground" : "border-foreground/20 hover:border-foreground/50"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value={m.value}
                  checked={method === m.value}
                  onChange={() => setMethod(m.value)}
                  className="mt-1 accent-foreground"
                />
                <m.icon className="mt-0.5 size-5 shrink-0 stroke-[1.25]" aria-hidden />
                <span>
                  <span className="block text-[0.9375rem]">{m.title}</span>
                  <span className="block text-xs text-muted-foreground">{m.hint}</span>
                </span>
              </label>
            ))}
          </div>
          {onSiteCard && <CardForm state={cardState} />}
          <label className="flex cursor-pointer items-start gap-3 border border-foreground/20 p-4">
            <input type="checkbox" name="giftPackaging" className="checkbox mt-1" />
            <Gift className="mt-0.5 size-5 shrink-0 stroke-[1.25]" aria-hidden />
            <span>
              <span className="block text-[0.9375rem]">Packaging spécial (offert)</span>
              <span className="block text-xs text-muted-foreground">
                Emballage soigné, sans prix visible — idéal pour offrir.
              </span>
            </span>
          </label>
        </section>
      </div>

      <aside
        className="space-y-6 bg-card p-6 md:p-8 lg:sticky lg:top-28 lg:self-start"
        aria-label="Récapitulatif"
      >
        <h2 className="eyebrow">4. Récapitulatif</h2>
        <ul className="space-y-4">
          {cart.lines
            .filter((l) => l.available)
            .map((l) => (
              <li key={l.id} className="flex gap-3 text-sm">
                <div className="relative aspect-[4/5] w-14 shrink-0 bg-secondary">
                  {l.image && (
                    <Image
                      src={l.image}
                      alt=""
                      fill
                      sizes="56px"
                      unoptimized={skipOptimization(l.image)}
                      className="object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate">{l.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {l.color} · {sizeLabel(l.size)} · x{l.quantity}
                  </p>
                </div>
                <span className="tabular-nums">{formatPrice(l.unitPrice * l.quantity)}</span>
              </li>
            ))}
        </ul>
        <div className="space-y-1.5 border-t border-foreground/15 pt-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Sous-total</span>
            <span className="tabular-nums">{formatPrice(cart.subtotal)}</span>
          </div>
          {cart.discount > 0 && (
            <div className="flex justify-between text-accent">
              <span>Remise ({cart.promoCode})</span>
              <span className="tabular-nums">-{formatPrice(cart.discount)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">Livraison</span>
            <span className="tabular-nums">
              {cart.shippingFee ? formatPrice(cart.shippingFee) : "Offerte"}
            </span>
          </div>
          <div className="flex items-baseline justify-between border-t border-foreground/15 pt-3">
            <span className="eyebrow">Total TTC</span>
            <span className="text-2xl font-semibold tabular-nums">{formatPrice(cart.total)}</span>
          </div>
          <p className="text-right text-xs text-muted-foreground">
            dont TVA 20 % : {formatPrice(vatFromTTC(cart.total))}
          </p>
        </div>
        <CheckboxField
          name="acceptTerms"
          label="J'accepte les conditions générales de vente et la politique de confidentialité."
          aria-invalid={!!e.acceptTerms || undefined}
        />
        {e.acceptTerms && <p className="-mt-3 text-sm text-destructive">{e.acceptTerms[0]}</p>}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-foreground/10 bg-background/95 p-4 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0">
          <Button type="submit" size="lg" className="w-full" loading={submitting} data-testid="pay-button">
            {method === "CARTE" ? (
              <>
                <Lock aria-hidden /> Payer {formatPrice(cart.total)}
              </>
            ) : (
              <>Confirmer la commande · {formatPrice(cart.total)}</>
            )}
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {method === "LIVRAISON"
            ? "Vous paierez en espèces au livreur à la réception de votre colis. Un email de confirmation vous sera envoyé."
            : null}
        </p>
        <p
          className={`text-xs leading-relaxed text-muted-foreground ${method === "LIVRAISON" ? "hidden" : ""}`}
        >
          {defaults.cardForm
            ? "Après validation, votre banque vous demandera de confirmer le paiement (3D Secure). Le montant n'est débité qu'une fois la commande validée."
            : "Vous allez être redirigé vers la page sécurisée du Centre Monétique Interbancaire (CMI). Vos données bancaires sont saisies uniquement chez la banque (3D Secure) et ne sont jamais transmises à notre boutique."}
        </p>
      </aside>
    </form>
  );
}

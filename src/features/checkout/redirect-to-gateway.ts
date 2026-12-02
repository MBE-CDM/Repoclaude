import type { RedirectForm } from "@/features/payment/types";

/** Soumet automatiquement le formulaire vers la page de paiement hébergée (POST). */
export function redirectToGateway({ url, fields }: RedirectForm) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

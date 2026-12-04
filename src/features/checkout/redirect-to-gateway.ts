import type { RedirectForm } from "@/features/payment/types";

/**
 * Soumet le formulaire (POST) vers la banque. Les champs carte éventuels sont
 * ajoutés ici, côté navigateur : ils partent directement chez la banque.
 */
export function redirectToGateway({ url, fields }: RedirectForm, cardFields: Record<string, string> = {}) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;
  for (const [name, value] of Object.entries({ ...fields, ...cardFields })) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

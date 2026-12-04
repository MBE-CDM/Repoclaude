/** Moyens de paiement acceptés (pictogrammes texte sobres, sans reproduire de logos de marque). */
export function PaymentMethods({ cashOnDelivery }: { cashOnDelivery: boolean }) {
  const chip =
    "flex h-7 items-center rounded border border-foreground/15 bg-card px-2 text-[0.6875rem] font-medium tracking-wide";
  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Moyens de paiement">
      <li className={chip}>VISA</li>
      <li className={chip}>Mastercard</li>
      <li className={chip}>CMI · 3D Secure</li>
      {cashOnDelivery && <li className={chip}>Paiement à la livraison</li>}
    </ul>
  );
}

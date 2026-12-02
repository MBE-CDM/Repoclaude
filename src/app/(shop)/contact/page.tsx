import { COMPANY, LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: "Contact" };

export default function Page() {
  return (
    <LegalPage title="Contact">
      <p>Notre équipe vous répond du lundi au samedi, de 9 h à 18 h (heure du Maroc), sous 24 h ouvrées.</p>
      <section>
        <h2>Email</h2>
        <p>
          <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> — précisez votre numéro de commande si
          besoin.
        </p>
      </section>
      <section>
        <h2>Téléphone / WhatsApp</h2>
        <p>{COMPANY.phone}</p>
      </section>
      <section>
        <h2>Adresse</h2>
        <p>
          {COMPANY.name}, {COMPANY.address}
        </p>
      </section>
    </LegalPage>
  );
}

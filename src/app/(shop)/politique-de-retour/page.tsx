import { COMPANY, LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: "Politique de retour et de remboursement" };

export default function Page() {
  return (
    <LegalPage title="Politique de retour et de remboursement" updated="décembre 2026">
      <section>
        <h2>30 jours pour changer d&apos;avis</h2>
        <p>
          Vous disposez de <strong>30 jours après réception</strong> pour retourner un article (le délai légal
          de rétractation est de 7 jours ; nous l&apos;étendons). Les articles doivent être non portés, non
          lavés, avec leurs étiquettes.
        </p>
      </section>
      <section>
        <h2>Comment faire</h2>
        <ul>
          <li>
            Écrivez-nous à <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> en indiquant votre numéro
            de commande.
          </li>
          <li>Nous vous envoyons les instructions de retour (point de dépôt ou enlèvement).</li>
          <li>
            Après réception et contrôle, le remboursement est effectué sur la carte utilisée sous 14 jours.
          </li>
        </ul>
      </section>
      <section>
        <h2>Frais</h2>
        <p>
          Retour gratuit au Maroc. Pour l&apos;international, les frais de retour sont à la charge du client,
          sauf article défectueux ou erreur de notre part. Les échanges de taille sont gratuits (sous réserve
          de stock).
        </p>
      </section>
    </LegalPage>
  );
}

import { COMPANY, LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: "Politique de confidentialité" };

export default function Page() {
  return (
    <LegalPage title="Confidentialité" updated="décembre 2026">
      <section>
        <h2>Responsable du traitement</h2>
        <p>
          {COMPANY.name}, {COMPANY.address}. Les traitements sont réalisés conformément à la loi n° 09-08
          relative à la protection des personnes physiques à l&apos;égard du traitement des données à
          caractère personnel, et déclarés auprès de la CNDP ({COMPANY.cndp}).
        </p>
      </section>
      <section>
        <h2>Données collectées et finalités</h2>
        <ul>
          <li>
            <strong>Compte</strong> : nom, prénom, email, téléphone, mot de passe (chiffré) — gestion de votre
            compte.
          </li>
          <li>
            <strong>Commande</strong> : adresse de livraison, articles, montants — exécution et suivi de la
            commande, facturation.
          </li>
          <li>
            <strong>Paiement</strong> : traité exclusivement par le CMI ; nous ne conservons que le résultat
            de la transaction, jamais les données de carte.
          </li>
          <li>
            <strong>Sécurité</strong> : adresse IP lors des connexions — prévention de la fraude (conservée 24
            h).
          </li>
        </ul>
      </section>
      <section>
        <h2>Durée de conservation</h2>
        <p>
          Données de compte : jusqu&apos;à la suppression du compte. Données de commande : 10 ans (obligations
          comptables).
        </p>
      </section>
      <section>
        <h2>Destinataires</h2>
        <p>
          Personnel habilité d&apos;MBE StylishDress, transporteur (nom, adresse, téléphone), CMI (paiement), hébergeur
          et service d&apos;envoi d&apos;emails, dans la stricte limite de leurs missions. Certains
          prestataires techniques peuvent être situés hors du Maroc ; ces transferts sont encadrés
          conformément à la loi 09-08.
        </p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>
          Le site n&apos;utilise que des cookies strictement nécessaires : session de connexion, panier et
          sécurité. Aucun cookie publicitaire ni de mesure d&apos;audience tierce.
        </p>
      </section>
      <section>
        <h2>Vos droits</h2>
        <p>
          Vous disposez d&apos;un droit d&apos;accès, de rectification et d&apos;opposition (articles 7, 8 et
          9 de la loi 09-08). Pour l&apos;exercer : <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.
          Vous pouvez aussi saisir la CNDP (www.cndp.ma).
        </p>
      </section>
    </LegalPage>
  );
}

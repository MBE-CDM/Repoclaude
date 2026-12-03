import { COMPANY, LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: "Mentions légales" };

export default function Page() {
  return (
    <LegalPage title="Mentions légales" updated="décembre 2026">
      <section>
        <h2>Éditeur du site</h2>
        <p>
          Le site MBE StylishDress est édité par <strong>{COMPANY.name}</strong>, {COMPANY.form} au capital de{" "}
          {COMPANY.capital}, dont le siège est situé {COMPANY.address}. RC : {COMPANY.rc} · ICE :{" "}
          {COMPANY.ice} · IF : {COMPANY.if}.
        </p>
        <p>
          Contact : <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> · {COMPANY.phone}. Directeur de la
          publication : {COMPANY.director}.
        </p>
      </section>
      <section>
        <h2>Hébergement</h2>
        <p>Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis — vercel.com.</p>
      </section>
      <section>
        <h2>Paiement</h2>
        <p>
          Les paiements par carte sont traités par le Centre Monétique Interbancaire (CMI) sur sa page
          sécurisée (3D Secure). MBE StylishDress n&apos;a jamais accès aux données de votre carte bancaire.
        </p>
      </section>
      <section>
        <h2>Propriété intellectuelle</h2>
        <p>
          Les textes, photographies, logos et éléments graphiques du site sont protégés par la loi n° 2-00
          relative aux droits d&apos;auteur et droits voisins. Toute reproduction sans autorisation écrite est
          interdite.
        </p>
      </section>
      <section>
        <h2>Données personnelles</h2>
        <p>
          Le traitement de vos données est décrit dans notre{" "}
          <a href="/confidentialite">politique de confidentialité</a> (loi n° 09-08). Déclaration CNDP :{" "}
          {COMPANY.cndp}.
        </p>
      </section>
    </LegalPage>
  );
}

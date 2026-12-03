import { COMPANY, LegalPage } from "@/features/legal/legal-page";

export const metadata = { title: "Conditions générales de vente" };

export default function Page() {
  return (
    <LegalPage title="Conditions générales de vente" updated="décembre 2026">
      <section>
        <h2>1. Objet</h2>
        <p>
          Les présentes conditions régissent les ventes conclues sur le site MBE StylishDress entre{" "}
          {COMPANY.name} (« le Vendeur ») et toute personne effectuant un achat (« le Client »), conformément
          à la loi n° 31-08 édictant des mesures de protection du consommateur. Toute commande implique leur
          acceptation.
        </p>
      </section>
      <section>
        <h2>2. Produits et prix</h2>
        <p>
          Les produits sont décrits avec la plus grande exactitude possible ; les couleurs peuvent légèrement
          varier selon les écrans. Les prix sont indiqués en dirhams marocains (MAD), toutes taxes comprises
          (TVA 20 % incluse), hors frais de livraison précisés avant validation de la commande. Le prix
          applicable est celui affiché au moment de la commande.
        </p>
      </section>
      <section>
        <h2>3. Commande</h2>
        <p>
          Le Client sélectionne ses articles, renseigne ses coordonnées et son adresse de livraison, accepte
          les présentes CGV puis procède au paiement. La commande est ferme après acceptation du paiement ; un
          email de confirmation récapitulant la commande est alors envoyé. La disponibilité est vérifiée au
          moment du paiement ; en cas de rupture, la commande est annulée sans qu&apos;aucun montant ne soit
          débité.
        </p>
      </section>
      <section>
        <h2>4. Paiement</h2>
        <p>
          Le paiement s&apos;effectue par carte bancaire (cartes marocaines, Visa, Mastercard) via la
          plateforme sécurisée du CMI avec authentification 3D Secure. Les données bancaires ne transitent pas
          par le site MBE StylishDress.
        </p>
      </section>
      <section>
        <h2>5. Livraison</h2>
        <p>
          Les délais et frais de livraison sont indiqués sur la page <a href="/aide/livraison">Livraison</a>{" "}
          et avant le paiement. En cas de retard important, le Client est informé par email. Le Client vérifie
          l&apos;état du colis à réception et signale toute anomalie au transporteur et au Vendeur sous 48
          heures.
        </p>
      </section>
      <section>
        <h2>6. Droit de rétractation et retours</h2>
        <p>
          Conformément à la loi n° 31-08, le Client dispose d&apos;un délai de 7 jours à compter de la
          réception pour se rétracter. MBE StylishDress étend ce délai à 30 jours : voir la{" "}
          <a href="/politique-de-retour">politique de retour</a>.
        </p>
      </section>
      <section>
        <h2>7. Garanties</h2>
        <p>
          Les produits bénéficient de la garantie légale contre les défauts de la chose vendue (Dahir des
          obligations et contrats). Tout article défectueux est échangé ou remboursé.
        </p>
      </section>
      <section>
        <h2>8. Données personnelles</h2>
        <p>
          Voir la <a href="/confidentialite">politique de confidentialité</a> (loi n° 09-08).
        </p>
      </section>
      <section>
        <h2>9. Litiges</h2>
        <p>
          Les présentes CGV sont soumises au droit marocain. En cas de litige, une solution amiable sera
          recherchée en priorité (<a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>) ; à défaut, les
          tribunaux compétents du siège du Vendeur seront saisis, sans préjudice des droits du consommateur.
        </p>
      </section>
    </LegalPage>
  );
}

import { LegalPage } from '@/components/LegalPage';

/**
 * Politique de confidentialité conforme à la loi n° 09-08 relative à la protection des personnes physiques
 * à l'égard du traitement des données à caractère personnel. À faire relire par un juriste et à déclarer à la CNDP.
 */
export default function Confidentialite() {
  return (
    <LegalPage
      title="Politique de confidentialité"
      updated="16 décembre 2026"
      intro="BourseMaroc Académie respecte la loi n° 09-08 relative à la protection des personnes physiques à l'égard du traitement des données à caractère personnel. Cette page explique quelles données nous traitons, pourquoi, et comment exercer vos droits."
      sections={[
        {
          title: '1. Responsable du traitement',
          body: [
            '[RAISON SOCIALE], [FORME JURIDIQUE] au capital de [MONTANT] MAD, RC [NUMÉRO], siège social : [ADRESSE], Maroc.',
            'Contact pour la protection des données : [ADRESSE E-MAIL DÉDIÉE].',
            'Traitement déclaré auprès de la Commission Nationale de contrôle de la protection des Données à caractère Personnel (CNDP) sous le numéro [NUMÉRO DE RÉCÉPISSÉ].',
          ],
        },
        {
          title: '2. Données traitées',
          body: [
            'Sans compte : aucune donnée personnelle n’est envoyée à nos serveurs. Votre progression, vos réglages et votre portefeuille fictif restent sur votre appareil.',
            'Avec un compte : adresse e-mail (ou identifiant Apple / Google), nom affiché, progression pédagogique (leçons terminées, résultats des quiz, XP, série), préférence de langue, jeton de notification si vous les activez, et état de votre abonnement.',
            'Paiements : ils sont traités par Apple, Google ou CMI. Nous ne recevons jamais votre numéro de carte bancaire.',
            'Nous ne collectons aucune donnée de localisation, aucun contact et aucune information sur vos placements réels.',
          ],
        },
        {
          title: '3. Finalités et bases légales',
          body: [
            'Fournir le service et synchroniser votre progression (exécution du contrat).',
            'Délivrer et permettre la vérification de votre certificat (exécution du contrat).',
            'Envoyer des rappels d’apprentissage (votre consentement, retirable à tout moment dans le Profil).',
            'Vous informer des nouveautés (consentement facultatif, case non cochée par défaut).',
          ],
        },
        {
          title: '4. Destinataires et hébergement',
          body: [
            'Les données sont hébergées par notre prestataire Supabase ([RÉGION D’HÉBERGEMENT]). Tout transfert hors du Maroc est soumis à l’autorisation préalable de la CNDP conformément aux articles 43 et 44 de la loi 09-08.',
            'Sous-traitants : Supabase (base de données et authentification), Expo (notifications), RevenueCat (gestion des abonnements sur mobile), CMI (paiement web). Aucune donnée n’est vendue ni cédée à des tiers à des fins publicitaires.',
          ],
        },
        {
          title: '5. Durée de conservation',
          body: [
            'Les données du compte sont conservées tant que le compte est actif, puis supprimées dans un délai de [DURÉE] après sa suppression ou après 3 ans d’inactivité.',
            'Les codes de certificat sont conservés pour permettre leur vérification, sauf demande de suppression.',
          ],
        },
        {
          title: '6. Vos droits',
          body: [
            'Vous disposez d’un droit d’accès, de rectification et d’opposition (articles 7 à 9 de la loi 09-08). Vous pouvez supprimer votre compte à tout moment depuis Profil › Mon compte.',
            'Pour les exercer, écrivez à [ADRESSE E-MAIL DÉDIÉE] en précisant l’adresse e-mail de votre compte. Réponse sous 30 jours.',
            'Vous pouvez également saisir la CNDP (www.cndp.ma).',
          ],
        },
        {
          title: '7. Sécurité',
          body: [
            'Connexions chiffrées (HTTPS), accès aux données limité par des règles de sécurité au niveau de chaque ligne de la base, aucun mot de passe stocké par l’application (connexion par lien e-mail, Apple ou Google).',
          ],
        },
        {
          title: '8. Mineurs',
          body: ['L’application s’adresse aux personnes de 18 ans et plus. Un mineur ne peut créer de compte qu’avec l’accord de son représentant légal.'],
        },
      ]}
    />
  );
}

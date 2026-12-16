import { LegalPage } from '@/components/LegalPage';

export default function Conditions() {
  return (
    <LegalPage
      title="Conditions d’utilisation"
      updated="16 décembre 2026"
      sections={[
        {
          title: '1. Objet',
          body: ['Les présentes conditions encadrent l’utilisation de l’application et du site BourseMaroc Académie, édités par [RAISON SOCIALE], [ADRESSE].'],
        },
        {
          title: '2. Accès',
          body: [
            'Les modules 1 à 3, le glossaire et le simulateur sont accessibles gratuitement. Les modules 4 à 8 et le certificat sont réservés aux abonnés Premium.',
            'L’utilisation sans compte est possible ; un compte permet de synchroniser la progression entre appareils.',
          ],
        },
        {
          title: '3. Abonnement',
          body: [
            'Sur iPhone et Android, l’abonnement est souscrit et facturé par Apple ou Google. Il se renouvelle automatiquement sauf résiliation au moins 24 heures avant la fin de la période, depuis les réglages du store.',
            'Sur le web, le paiement est traité par CMI. La résiliation prend effet à la fin de la période en cours.',
            'Les prix sont indiqués TTC, en dirhams ou dans la devise de votre store.',
          ],
        },
        {
          title: '4. Nature du contenu',
          body: [
            'Contenu éducatif uniquement, ne constitue pas un conseil en investissement. Voir la page « Avertissement ».',
            'Le certificat atteste du suivi du parcours pédagogique. Il ne constitue ni un diplôme d’État, ni une certification professionnelle reconnue par l’AMMC.',
          ],
        },
        {
          title: '5. Propriété intellectuelle',
          body: ['Les leçons, vidéos, quiz, illustrations et le code de l’application sont protégés. Toute reproduction sans autorisation est interdite.'],
        },
        {
          title: '6. Droit applicable',
          body: ['Les présentes conditions sont soumises au droit marocain. Tout litige relève des tribunaux compétents de [VILLE].'],
        },
      ]}
    />
  );
}

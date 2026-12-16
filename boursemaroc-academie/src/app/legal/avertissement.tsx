import { LegalPage } from '@/components/LegalPage';

export default function Avertissement() {
  return (
    <LegalPage
      title="Avertissement"
      updated="16 décembre 2026"
      intro="Contenu éducatif uniquement, ne constitue pas un conseil en investissement."
      sections={[
        {
          title: 'Un outil pédagogique',
          body: [
            'BourseMaroc Académie explique le fonctionnement des marchés financiers marocains. Aucune leçon, aucun quiz et aucune fonctionnalité ne constitue une recommandation d’acheter, de vendre ou de conserver un instrument financier.',
            'BourseMaroc Académie n’est ni une société de bourse, ni un conseiller en investissement financier agréé par l’AMMC. L’application ne permet pas d’investir de l’argent réel.',
          ],
        },
        {
          title: 'Un simulateur entièrement fictif',
          body: [
            'Le simulateur utilise 100 000 MAD d’argent virtuel et des sociétés inventées (Atlas Banque, Maghreb Télécom…). Leurs cours sont générés par un algorithme et n’ont aucun lien avec des titres réellement cotés à la Bourse de Casablanca.',
            'Les performances obtenues dans le simulateur ne préjugent en rien de résultats sur un marché réel.',
          ],
        },
        {
          title: 'Les risques réels',
          body: [
            'Investir en bourse comporte un risque de perte en capital, partielle ou totale. Les performances passées ne préjugent pas des performances futures.',
            'Avant tout investissement réel, renseignez-vous auprès d’un intermédiaire agréé par l’AMMC (liste sur www.ammc.ma) et n’investissez que l’argent dont vous n’avez pas besoin à court terme.',
          ],
        },
        {
          title: 'Fiscalité et finance participative',
          body: [
            'Les contenus sur la fiscalité et la finance participative sont généraux, datés et validés par des experts avant publication. Ils peuvent évoluer avec la loi de finances ou les avis du Conseil Supérieur des Oulémas. Consultez un professionnel pour votre situation personnelle.',
          ],
        },
      ]}
    />
  );
}

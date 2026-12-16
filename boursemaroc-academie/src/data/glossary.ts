import type { GlossaryTerm } from './types';

export const GLOSSARY: GlossaryTerm[] = [
  { id: 'action', term: 'Action', category: 'Produits', definition: "Titre de propriété représentant une part du capital d'une société.", moduleId: 'm1' },
  { id: 'obligation', term: 'Obligation', category: 'Produits', definition: "Titre de créance : un prêt accordé à un État ou une entreprise, qui verse des intérêts et est remboursé à l'échéance.", moduleId: 'm1' },
  { id: 'opcvm', term: 'OPCVM', category: 'Produits', definition: "Organisme de Placement Collectif en Valeurs Mobilières : fonds qui investit l'épargne de nombreux investisseurs dans un portefeuille diversifié.", moduleId: 'm1' },
  { id: 'dividende', term: 'Dividende', category: 'Produits', definition: "Part du bénéfice qu'une société peut décider de verser à ses actionnaires. Jamais garanti.", moduleId: 'm1' },
  { id: 'ammc', term: 'AMMC', category: 'Acteurs', definition: "Autorité Marocaine du Marché des Capitaux : le régulateur qui protège l'épargne investie et contrôle les intermédiaires.", moduleId: 'm2' },
  { id: 'bvc', term: 'Bourse de Casablanca', category: 'Acteurs', definition: 'Le marché où se négocient les titres des sociétés cotées au Maroc. Elle publie les cours et les indices.', moduleId: 'm2' },
  { id: 'maroclear', term: 'Maroclear', category: 'Acteurs', definition: 'Le dépositaire central : il enregistre les titres et assure le règlement-livraison des opérations.', moduleId: 'm2' },
  { id: 'sdb', term: 'Société de bourse', category: 'Acteurs', definition: 'Intermédiaire agréé, seul habilité à exécuter les ordres de bourse.', moduleId: 'm2' },
  { id: 'bam', term: 'Bank Al-Maghrib', category: 'Acteurs', definition: 'La banque centrale du Maroc. Elle conduit la politique monétaire et fixe le taux directeur.', moduleId: 'm2' },
  { id: 'masi', term: 'MASI', category: 'Analyse', definition: "Indice regroupant l'ensemble des valeurs cotées à la Bourse de Casablanca.", moduleId: 'm3' },
  { id: 'masi20', term: 'MASI 20', category: 'Analyse', definition: 'Indice des 20 valeurs les plus importantes et les plus échangées de la cote.', moduleId: 'm3' },
  { id: 'compte-titres', term: 'Compte titres', category: 'Ordres', definition: 'Compte sur lequel sont conservés vos titres (actions, obligations, parts d’OPCVM).', moduleId: 'm4' },
  { id: 'ordre-marche', term: 'Ordre au marché', category: 'Ordres', definition: 'Ordre exécuté au meilleur prix disponible, immédiatement. Le prix final n’est pas maîtrisé.', moduleId: 'm4' },
  { id: 'ordre-limite', term: 'Ordre à cours limité', category: 'Ordres', definition: 'Ordre exécuté uniquement à un prix égal ou meilleur que la limite fixée. L’exécution n’est pas garantie.', moduleId: 'm4' },
  { id: 'plus-value', term: 'Plus-value', category: 'Fiscalité', definition: 'Gain réalisé en vendant un titre plus cher que son prix d’achat. Elle peut être imposée.', moduleId: 'm5' },
  { id: 'per', term: 'PER', category: 'Analyse', definition: 'Price Earning Ratio : cours de l’action divisé par le bénéfice par action.', moduleId: 'm6' },
  { id: 'support', term: 'Support', category: 'Analyse', definition: 'En analyse technique, niveau de prix où la baisse a eu tendance à s’arrêter dans le passé.', moduleId: 'm6' },
  { id: 'diversification', term: 'Diversification', category: 'Analyse', definition: 'Répartir son épargne entre plusieurs titres et secteurs pour réduire le risque.', moduleId: 'm7' },
];

export const GLOSSARY_CATEGORIES = ['Tous', 'Produits', 'Acteurs', 'Ordres', 'Analyse', 'Fiscalité'] as const;

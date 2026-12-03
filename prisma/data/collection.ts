/**
 * Collection de démonstration MBE StylishDress — photos réelles (Unsplash).
 * Chaque photo est référencée par sa catégorie et son rang dans
 * prisma/data/unsplash-collection.json ; la couleur déclarée correspond à ce
 * que montre la photo (le client voit ce qu'il commande).
 * ⚠ Photos de démonstration : à remplacer par les photos de VOS articles avant la vente.
 */
export type CollectionPhoto = { cat: string; index: number; color: string; hex: string };
export type CollectionProduct = {
  name: string;
  category: "h-tshirts" | "h-pantalons" | "h-vestes" | "f-robes" | "f-tops" | "f-pantalons";
  description: string;
  price: number; // MAD TTC
  salePrice?: number;
  featured?: boolean;
  sizes: ("XS" | "S" | "M" | "L" | "XL" | "XXL")[];
  photos: CollectionPhoto[];
};

const MEN = ["S", "M", "L", "XL", "XXL"] as CollectionProduct["sizes"];
const WOMEN = ["XS", "S", "M", "L", "XL"] as CollectionProduct["sizes"];

export const COLLECTION: CollectionProduct[] = [
  // ---- Homme · T-shirts & polos
  {
    name: "T-shirt Essentiel Coton Bio",
    category: "h-tshirts",
    price: 149,
    sizes: MEN,
    featured: true,
    description:
      "Le basique indispensable : coton biologique 180 g/m², coupe droite, col rond renforcé. Doux, respirant et résistant au lavage.",
    photos: [
      { cat: "h-tshirts", index: 12, color: "Blanc", hex: "#F7F4EE" },
      { cat: "h-tshirts", index: 10, color: "Noir", hex: "#141210" },
    ],
  },
  {
    name: "Polo Piqué Classique",
    category: "h-tshirts",
    price: 259,
    salePrice: 199,
    sizes: MEN,
    featured: true,
    description:
      "Polo en maille piquée 100 % coton, patte de boutonnage à deux boutons et bords côtes. Élégant au quotidien.",
    photos: [
      { cat: "h-tshirts", index: 13, color: "Bleu ciel", hex: "#A9C6E3" },
      { cat: "h-tshirts", index: 16, color: "Rose", hex: "#E3B9C9" },
    ],
  },
  {
    name: "Chemise Imprimée Manches Courtes",
    category: "h-tshirts",
    price: 289,
    sizes: MEN,
    description:
      "Chemise légère en viscose à motif graphique, col classique et coupe ajustée. Pour les soirées d'été.",
    photos: [
      { cat: "h-tshirts", index: 2, color: "Noir imprimé", hex: "#26262B" },
      { cat: "h-tshirts", index: 0, color: "Blanc imprimé", hex: "#E9E6E0" },
    ],
  },
  {
    name: "T-shirt Oversize Lourd",
    category: "h-tshirts",
    price: 199,
    salePrice: 159,
    sizes: MEN,
    description: "Coupe ample et épaules tombantes, coton épais 240 g/m² pour un tombé structuré.",
    photos: [
      { cat: "h-tshirts", index: 4, color: "Blanc", hex: "#F7F4EE" },
      { cat: "h-tshirts", index: 3, color: "Vert d'eau", hex: "#BFE3CF" },
    ],
  },

  // ---- Homme · Pantalons
  {
    name: "Chino Slim Stretch",
    category: "h-pantalons",
    price: 349,
    sizes: MEN,
    featured: true,
    description:
      "Chino en sergé de coton stretch, coupe slim confortable. Se porte aussi bien au bureau qu'en week-end.",
    photos: [
      { cat: "h-pantalons", index: 4, color: "Blanc", hex: "#F2EFE8" },
      { cat: "h-pantalons", index: 5, color: "Gris", hex: "#8E8B86" },
    ],
  },
  {
    name: "Pantalon de Costume Marine",
    category: "h-pantalons",
    price: 449,
    salePrice: 359,
    sizes: MEN,
    description:
      "Pantalon de costume en laine mélangée, pli marqué et ceinture ajustable. L'élégance sans effort.",
    photos: [{ cat: "h-pantalons", index: 1, color: "Marine", hex: "#1E2F5A" }],
  },
  {
    name: "Pantalon Slim Ville",
    category: "h-pantalons",
    price: 329,
    sizes: MEN,
    description: "Pantalon slim en twill stretch, finition nette, idéal avec une chemise ou un pull fin.",
    photos: [
      { cat: "h-pantalons", index: 7, color: "Bleu nuit", hex: "#1C2433" },
      { cat: "h-pantalons", index: 3, color: "Noir", hex: "#141210" },
    ],
  },

  // ---- Homme · Vestes
  {
    name: "Veste Camel en Suédine",
    category: "h-vestes",
    price: 699,
    sizes: MEN,
    featured: true,
    description:
      "Veste courte en suédine douce, col chemise et poches poitrine. La pièce chaleureuse de la mi-saison.",
    photos: [
      { cat: "h-vestes", index: 0, color: "Camel", hex: "#B9773E" },
      { cat: "h-vestes", index: 7, color: "Camel", hex: "#B9773E" },
    ],
  },
  {
    name: "Veste en Jean Classique",
    category: "h-vestes",
    price: 549,
    salePrice: 439,
    sizes: MEN,
    description:
      "La veste en jean intemporelle : denim rigide, boutons métalliques, coupe légèrement courte.",
    photos: [
      { cat: "h-vestes", index: 3, color: "Denim", hex: "#5B7DA6" },
      { cat: "h-vestes", index: 10, color: "Denim", hex: "#5B7DA6" },
    ],
  },
  {
    name: "Blazer Gris Chiné",
    category: "h-vestes",
    price: 799,
    sizes: MEN,
    description:
      "Blazer non doublé en laine chinée, épaules naturelles, deux boutons. Se porte sur un t-shirt comme sur une chemise.",
    photos: [
      { cat: "h-vestes", index: 1, color: "Gris", hex: "#7D7F84" },
      { cat: "h-vestes", index: 5, color: "Gris", hex: "#7D7F84" },
    ],
  },

  // ---- Femme · Robes
  {
    name: "Robe Chemise Ceinturée",
    category: "f-robes",
    price: 459,
    sizes: WOMEN,
    featured: true,
    description:
      "Robe chemise mi-longue en lin et coton, ceinture à nouer et manches courtes. Fraîche et élégante.",
    photos: [
      { cat: "f-robes", index: 6, color: "Corail", hex: "#E0715A" },
      { cat: "f-robes", index: 8, color: "Corail", hex: "#E0715A" },
    ],
  },
  {
    name: "Robe Midi Fleurie",
    category: "f-robes",
    price: 429,
    salePrice: 299,
    sizes: WOMEN,
    description: "Robe fluide en viscose imprimée, jupe évasée. Légère et confortable du matin au soir.",
    photos: [
      { cat: "f-robes", index: 12, color: "Blanc fleuri", hex: "#F1ECE4" },
      { cat: "f-robes", index: 17, color: "Rouge fleuri", hex: "#C23B32" },
    ],
  },
  {
    name: "Robe Fourreau Ajustée",
    category: "f-robes",
    price: 389,
    sizes: WOMEN,
    description:
      "Robe près du corps en maille stretch, longueur genou. Une silhouette nette pour toutes les occasions.",
    photos: [
      { cat: "f-robes", index: 10, color: "Rose poudré", hex: "#D9A3A0" },
      { cat: "f-robes", index: 13, color: "Bleu roi", hex: "#2340A8" },
    ],
  },
  {
    name: "Petite Robe Noire",
    category: "f-robes",
    price: 349,
    sizes: WOMEN,
    description:
      "La petite robe noire réinventée : coupe droite, manches courtes, tissu fluide qui ne se froisse pas.",
    photos: [{ cat: "f-robes", index: 5, color: "Noir", hex: "#141210" }],
  },

  // ---- Femme · Tops & blouses
  {
    name: "Blouse Col Lavallière",
    category: "f-tops",
    price: 289,
    salePrice: 229,
    sizes: WOMEN,
    featured: true,
    description:
      "Blouse en crêpe fluide avec lavallière à nouer. Se porte rentrée dans un pantalon ou sous un blazer.",
    photos: [
      { cat: "f-tops", index: 14, color: "Blanc", hex: "#F7F4EE" },
      { cat: "f-tops", index: 15, color: "Blanc", hex: "#F7F4EE" },
    ],
  },
  {
    name: "Top Brodé Ajouré",
    category: "f-tops",
    price: 199,
    sizes: WOMEN,
    description: "Top en coton à broderie anglaise ajourée, manches courtes. La fraîcheur des beaux jours.",
    photos: [{ cat: "f-tops", index: 2, color: "Blanc", hex: "#F7F4EE" }],
  },
  {
    name: "Chemise Rayée",
    category: "f-tops",
    price: 279,
    sizes: WOMEN,
    description:
      "Chemise en popeline de coton à fines rayures, coupe droite. Un classique qui structure la silhouette.",
    photos: [{ cat: "f-tops", index: 16, color: "Rayé noir et blanc", hex: "#9A9A9A" }],
  },

  // ---- Femme · Pantalons
  {
    name: "Pantalon Large Taille Haute",
    category: "f-pantalons",
    price: 369,
    sizes: WOMEN,
    featured: true,
    description: "Pantalon à jambes larges et taille haute. Allonge la silhouette avec élégance.",
    photos: [
      { cat: "f-pantalons", index: 1, color: "Rouille", hex: "#B5652B" },
      { cat: "f-pantalons", index: 19, color: "Blanc", hex: "#F2EFE8" },
    ],
  },
  {
    name: "Jean Mom Fit",
    category: "f-pantalons",
    price: 379,
    salePrice: 299,
    sizes: WOMEN,
    description: "Jean taille haute coupe mom, jambe légèrement fuselée, denim 100 % coton.",
    photos: [{ cat: "f-pantalons", index: 6, color: "Denim clair", hex: "#8FA9C8" }],
  },
  {
    name: "Pantalon Fluide Imprimé",
    category: "f-pantalons",
    price: 339,
    sizes: WOMEN,
    description: "Pantalon large en viscose imprimée, taille élastiquée. Confort absolu et allure estivale.",
    photos: [
      { cat: "f-pantalons", index: 3, color: "Imprimé rouge", hex: "#C24A3A" },
      { cat: "f-pantalons", index: 2, color: "Imprimé rouge", hex: "#C24A3A" },
    ],
  },
];

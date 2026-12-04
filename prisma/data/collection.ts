/**
 * Collection homme MBE StylishDress — photos réelles (Unsplash).
 * Chaque photo est référencée par sa catégorie de recherche et son rang dans
 * prisma/data/unsplash-collection.json ; la couleur déclarée correspond à la photo.
 * Une couleur peut ne pas avoir de photo dédiée (`photo: null`) : la galerie
 * garde alors la photo affichée.
 * ⚠ Photos de démonstration : à remplacer par les photos de VOS articles avant la vente.
 */
export type CategoryKey =
  "pulls" | "chemises" | "pantalons" | "vestes" | "survetements" | "polos" | "shorts" | "tshirts";

export type CollectionColor = { color: string; hex: string; photo: { cat: string; index: number } | null };
export type CollectionProduct = {
  name: string;
  category: CategoryKey;
  description: string;
  price: number; // DH TTC
  salePrice?: number;
  featured?: boolean;
  sizes: ("S" | "M" | "L" | "XL" | "XXL")[];
  colors: CollectionColor[];
};

/** Catégories du menu, dans l'ordre d'affichage. */
export const MEN_CATEGORIES: { key: CategoryKey; name: string; slug: string }[] = [
  { key: "pulls", name: "Pulls", slug: "homme-pulls" },
  { key: "chemises", name: "Chemises", slug: "homme-chemises" },
  { key: "pantalons", name: "Pantalons", slug: "homme-pantalons" },
  { key: "vestes", name: "Vestes / Bombers", slug: "homme-vestes-bombers" },
  { key: "survetements", name: "Survêtements & Ensembles", slug: "homme-survetements-ensembles" },
  { key: "polos", name: "Polos", slug: "homme-polos" },
  { key: "shorts", name: "Shorts", slug: "homme-shorts" },
  { key: "tshirts", name: "Tee-shirts", slug: "homme-tee-shirts" },
];

const ALL = ["S", "M", "L", "XL", "XXL"] as CollectionProduct["sizes"];
const p = (cat: string, index: number) => ({ cat, index });

export const COLLECTION: CollectionProduct[] = [
  // ---- Pulls
  {
    name: "Pull torsadé demi-zip",
    category: "pulls",
    price: 579,
    salePrice: 289,
    featured: true,
    sizes: ALL,
    description:
      "Pull en maille torsadée épaisse, col montant zippé. Doux, chaud et facile à porter sur une chemise ou un tee-shirt. Composition : 70 % coton, 30 % acrylique.",
    colors: [
      { color: "Bleu marine", hex: "#1F2A44", photo: p("pull-demi-zip", 9) },
      { color: "Camel", hex: "#C19A6B", photo: p("pull-demi-zip", 3) },
      { color: "Blanc cassé", hex: "#F2EEE3", photo: p("pull-demi-zip", 1) },
      { color: "Vert royal", hex: "#1F5C45", photo: p("pull-demi-zip", 7) },
      { color: "Bordeaux", hex: "#6D1A2A", photo: p("pulls", 1) },
      { color: "Bleu jean", hex: "#5B7DA6", photo: null },
      { color: "Marron chocolat", hex: "#4A2C22", photo: p("pull-demi-zip", 11) },
      { color: "Tabac", hex: "#8A5A35", photo: p("pulls", 9) },
      { color: "Beige clair", hex: "#E3D5BD", photo: null },
    ],
  },
  {
    name: "Pull col rond côtelé",
    category: "pulls",
    price: 349,
    sizes: ALL,
    description: "Pull fin en maille côtelée, col rond. La pièce de base, à superposer toute l'année.",
    colors: [
      { color: "Gris chiné", hex: "#9A9A98", photo: p("pulls", 12) },
      { color: "Rouge brique", hex: "#B3402C", photo: p("pulls", 14) },
    ],
  },
  {
    name: "Pull col roulé",
    category: "pulls",
    price: 399,
    salePrice: 319,
    sizes: ALL,
    description: "Col roulé en maille douce, coupe ajustée. Élégant sous une veste ou un manteau.",
    colors: [{ color: "Écru", hex: "#E9E2D2", photo: p("pulls", 2) }],
  },

  // ---- Chemises
  {
    name: "Chemise Oxford",
    category: "chemises",
    price: 329,
    featured: true,
    sizes: ALL,
    description:
      "Chemise en coton Oxford, col boutonné, coupe droite. L'indispensable du vestiaire masculin.",
    colors: [
      { color: "Bleu ciel", hex: "#A9C6E3", photo: p("chemises", 4) },
      { color: "Blanc", hex: "#F7F5F0", photo: p("chemises", 0) },
    ],
  },
  {
    name: "Chemise en lin col mao",
    category: "chemises",
    price: 359,
    salePrice: 279,
    sizes: ALL,
    description:
      "Chemise légère en lin, col mao, manches longues retroussables. Fraîche pour l'été marocain.",
    colors: [{ color: "Écru", hex: "#ECE6D8", photo: p("chemises", 6) }],
  },
  {
    name: "Chemisette imprimée",
    category: "chemises",
    price: 279,
    sizes: ALL,
    description: "Chemise manches courtes en viscose imprimée, col classique. Pour les soirées d'été.",
    colors: [{ color: "Bleu nuit imprimé", hex: "#1E2433", photo: p("chemises", 7) }],
  },

  // ---- Pantalons
  {
    name: "Pantalon chino",
    category: "pantalons",
    price: 349,
    sizes: ALL,
    description: "Chino en sergé de coton stretch, coupe slim confortable.",
    colors: [
      { color: "Blanc", hex: "#F2EFE8", photo: p("pantalons", 4) },
      { color: "Gris", hex: "#8E8B86", photo: p("pantalons", 5) },
    ],
  },
  {
    name: "Pantalon de costume",
    category: "pantalons",
    price: 449,
    salePrice: 359,
    sizes: ALL,
    description: "Pantalon de costume en laine mélangée, pli marqué et taille ajustable.",
    colors: [
      { color: "Bleu roi", hex: "#22388C", photo: p("pantalons", 1) },
      { color: "Noir", hex: "#141210", photo: p("pantalons", 0) },
    ],
  },

  // ---- Vestes / Bombers
  {
    name: "Blouson en suédine",
    category: "vestes",
    price: 699,
    featured: true,
    sizes: ALL,
    description: "Blouson court en suédine douce, col chemise et poches poitrine. La pièce de la mi-saison.",
    colors: [{ color: "Camel", hex: "#B9773E", photo: p("vestes", 0) }],
  },
  {
    name: "Bomber classique",
    category: "vestes",
    price: 549,
    salePrice: 449,
    sizes: ALL,
    description: "Bomber léger en nylon mat, bords côtes et poche zippée sur la manche.",
    colors: [{ color: "Noir", hex: "#141210", photo: p("vestes", 4) }],
  },

  // ---- Survêtements & Ensembles
  {
    name: "Survêtement bicolore",
    category: "survetements",
    price: 499,
    sizes: ALL,
    description: "Ensemble veste zippée et pantalon de survêtement à bandes contrastées.",
    colors: [{ color: "Rouge et noir", hex: "#C0272D", photo: p("survetements", 2) }],
  },
  {
    name: "Ensemble jogging",
    category: "survetements",
    price: 449,
    salePrice: 369,
    featured: true,
    sizes: ALL,
    description: "Ensemble sweat zippé et jogging en molleton gratté, coupe ajustée.",
    colors: [{ color: "Noir", hex: "#141210", photo: p("survetements", 3) }],
  },

  // ---- Polos
  {
    name: "Polo piqué",
    category: "polos",
    price: 259,
    sizes: ALL,
    description: "Polo en maille piquée 100 % coton, patte deux boutons, bords côtes.",
    colors: [
      { color: "Noir", hex: "#141210", photo: p("polos", 0) },
      { color: "Bleu roi", hex: "#22388C", photo: p("polos", 6) },
    ],
  },
  {
    name: "Polo coton premium",
    category: "polos",
    price: 299,
    salePrice: 229,
    sizes: ALL,
    description: "Polo en coton peigné au toucher soyeux, coupe ajustée.",
    colors: [
      { color: "Bleu ciel", hex: "#A9C6E3", photo: p("polos", 12) },
      { color: "Rose", hex: "#E3B9C9", photo: p("polos", 13) },
    ],
  },

  // ---- Shorts
  {
    name: "Short chino",
    category: "shorts",
    price: 229,
    sizes: ALL,
    description: "Short en sergé de coton, longueur au-dessus du genou, ceinture à passants.",
    colors: [
      { color: "Blanc", hex: "#F2EFE8", photo: p("shorts", 3) },
      { color: "Beige", hex: "#D8C7A6", photo: p("shorts", 14) },
    ],
  },
  {
    name: "Short cargo",
    category: "shorts",
    price: 249,
    sizes: ALL,
    description: "Short cargo en coton robuste, poches latérales à rabat.",
    colors: [{ color: "Kaki", hex: "#7A7253", photo: p("shorts", 1) }],
  },

  // ---- Tee-shirts
  {
    name: "Tee-shirt essentiel",
    category: "tshirts",
    price: 149,
    featured: true,
    sizes: ALL,
    description: "Coton biologique 180 g/m², coupe droite, col rond renforcé.",
    colors: [
      { color: "Blanc", hex: "#F7F5F0", photo: p("tshirts", 12) },
      { color: "Noir", hex: "#141210", photo: p("tshirts", 10) },
    ],
  },
  {
    name: "Tee-shirt col rond",
    category: "tshirts",
    price: 129,
    salePrice: 99,
    sizes: ALL,
    description: "Tee-shirt en jersey léger, coupe ajustée. Idéal sous une chemise ouverte.",
    colors: [{ color: "Vert d'eau", hex: "#BFE3CF", photo: p("tshirts", 3) }],
  },
];

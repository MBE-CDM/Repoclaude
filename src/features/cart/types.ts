/** Représentation du panier envoyée à l'interface (aucune donnée sensible). */
export type CartLineView = {
  id: string;
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  image: string | null;
  size: string;
  color: string;
  colorHex: string | null;
  unitPrice: number; // prix effectif (promo incluse)
  originalPrice: number; // prix avant prix barré
  quantity: number;
  stock: number;
  /** false si produit retiré, désactivé ou épuisé : exclu des totaux. */
  available: boolean;
  issue: string | null; // message à afficher (« Plus que 2 en stock »…)
};

export type CartView = {
  lines: CartLineView[];
  count: number; // nombre d'articles disponibles
  promoCode: string | null;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  remainingForFreeShipping: number;
  remainingItemsForFreeShipping: number;
  freeShippingThreshold: number;
  freeShippingMinItems: number;
  promoError: string | null;
};

export const EMPTY_CART: CartView = {
  lines: [],
  count: 0,
  promoCode: null,
  subtotal: 0,
  discount: 0,
  shippingFee: 0,
  total: 0,
  remainingForFreeShipping: 0,
  remainingItemsForFreeShipping: 0,
  freeShippingThreshold: 0,
  freeShippingMinItems: 0,
  promoError: null,
};

export const MAX_QTY_PER_LINE = 10;

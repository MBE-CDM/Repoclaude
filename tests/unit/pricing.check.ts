// Vérification des règles de prix du panier : npx tsx tests/unit/pricing.check.ts
import { computeTotals } from "../../src/features/cart/pricing";
const S = { shippingFee: 3000, freeShippingThreshold: 50000 };
const base = { id: "p", code: "X", active: true, startsAt: new Date(Date.now() - 1e6), endsAt: new Date(Date.now() + 1e6), minAmount: null, maxUses: null, usedCount: 0, createdAt: new Date(), updatedAt: new Date() } as any;
const L = (p: number, q = 1, a = true) => ({ unitPrice: p, quantity: q, available: a });
const t = (name: string, got: any, exp: any) => console.log(JSON.stringify(got) === JSON.stringify(exp) ? "✅" : "❌", name, JSON.stringify(got));
const pick = (x: any) => [x.subtotal, x.discount, x.shippingFee, x.total, x.promoError];
t("sous 500 : livraison 30", pick(computeTotals([L(14900, 2)], null, S)), [29800, 0, 3000, 32800, null]);
t("dès 500 : offerte", pick(computeTotals([L(25000, 2)], null, S)), [50000, 0, 0, 50000, null]);
t("article indisponible exclu", pick(computeTotals([L(10000), L(99900, 1, false)], null, S)), [10000, 0, 3000, 13000, null]);
t("-10 % arrondi", pick(computeTotals([L(33333)], { ...base, type: "POURCENTAGE", value: 10 }, S)), [33333, 3333, 3000, 33000, null]);
t("remise fait repasser sous le seuil", pick(computeTotals([L(52000)], { ...base, type: "POURCENTAGE", value: 10 }, S)), [52000, 5200, 3000, 49800, null]);
t("fixe plafonné", pick(computeTotals([L(3000)], { ...base, type: "MONTANT_FIXE", value: 5000 }, S)), [3000, 3000, 3000, 3000, null]);
t("minimum non atteint", pick(computeTotals([L(30000)], { ...base, type: "MONTANT_FIXE", value: 5000, minAmount: 40000 }, S))[1], 0);
t("expiré", computeTotals([L(30000)], { ...base, type: "POURCENTAGE", value: 10, endsAt: new Date(0) }, S).promoError, "Ce code promo a expiré.");
t("épuisé", computeTotals([L(30000)], { ...base, type: "POURCENTAGE", value: 10, maxUses: 5, usedCount: 5 }, S).promoError, "Ce code promo a atteint sa limite d'utilisation.");
t("panier vide : 0", pick(computeTotals([], null, S)), [0, 0, 0, 0, null]);
// Livraison offerte dès 3 articles
const S3 = { shippingFee: 3000, freeShippingThreshold: 0, freeShippingMinItems: 3 };
t("2 articles : livraison payante, il en manque 1", [computeTotals([L(10000, 2)], null, S3).shippingFee, computeTotals([L(10000, 2)], null, S3).remainingItemsForFreeShipping], [3000, 1]);
t("3 articles : livraison offerte", computeTotals([L(10000), L(5000, 2)], null, S3).shippingFee, 0);
t("article indisponible non compté", computeTotals([L(10000, 2), L(5000, 1, false)], null, S3).shippingFee, 3000);

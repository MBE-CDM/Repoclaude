import { STARTING_CASH } from '@/data/securities';
import { cancelOrder, emptyPortfolio, estimate, placeOrder, processPending, valuation, type Portfolio } from '@/logic/simulator';

const order = (o: Partial<Parameters<typeof placeOrder>[1]> = {}) => ({ ticker: 'ATB', side: 'buy' as const, type: 'market' as const, quantity: 10, ...o });

function mustPlace(p: Portfolio, o: Parameters<typeof placeOrder>[1], price: number) {
  const r = placeOrder(p, o, price);
  if ('error' in r) throw new Error(r.error);
  return r;
}

describe('simulateur', () => {
  it('démarre avec 100 000 MAD fictifs', () => {
    expect(emptyPortfolio().cash).toBe(STARTING_CASH);
  });

  it('applique les frais simulés à l’achat et à la vente', () => {
    expect(estimate('buy', 10, 100)).toEqual({ gross: 1000, fee: 6, total: 1006 });
    expect(estimate('sell', 10, 100)).toEqual({ gross: 1000, fee: 6, total: 994 });
  });

  it('exécute un achat au marché et met à jour la position', () => {
    const { portfolio, order: o } = mustPlace(emptyPortfolio(), order(), 200);
    expect(o.status).toBe('filled');
    expect(portfolio.cash).toBeCloseTo(STARTING_CASH - 2012);
    expect(portfolio.positions).toEqual([expect.objectContaining({ ticker: 'ATB', quantity: 10, avgPrice: 200 })]);
  });

  it('refuse un achat sans liquidités suffisantes', () => {
    expect(placeOrder(emptyPortfolio(), order({ quantity: 1000 }), 200)).toEqual({ error: 'cash' });
  });

  it('refuse une quantité invalide', () => {
    expect(placeOrder(emptyPortfolio(), order({ quantity: 0 }), 200)).toEqual({ error: 'quantity' });
    expect(placeOrder(emptyPortfolio(), order({ quantity: 1.5 }), 200)).toEqual({ error: 'quantity' });
  });

  it('refuse de vendre des titres non détenus', () => {
    expect(placeOrder(emptyPortfolio(), order({ side: 'sell' }), 200)).toEqual({ error: 'shares' });
  });

  it('calcule le prix moyen sur deux achats', () => {
    const a = mustPlace(emptyPortfolio(), order(), 100).portfolio;
    const b = mustPlace(a, order(), 200).portfolio;
    expect(b.positions[0]).toEqual(expect.objectContaining({ quantity: 20, avgPrice: 150 }));
  });

  it('vend une partie puis la totalité de la position', () => {
    const a = mustPlace(emptyPortfolio(), order(), 100).portfolio;
    const b = mustPlace(a, order({ side: 'sell', quantity: 4 }), 120).portfolio;
    expect(b.positions[0].quantity).toBe(6);
    const c = mustPlace(b, order({ side: 'sell', quantity: 6 }), 120).portfolio;
    expect(c.positions).toHaveLength(0);
  });

  it('met en attente un ordre limité non atteint, puis l’exécute au bon prix', () => {
    const { portfolio, order: o } = mustPlace(emptyPortfolio(), order({ type: 'limit', limitPrice: 180 }), 200);
    expect(o.status).toBe('pending');
    expect(processPending(portfolio, { ATB: 190 }).orders[0].status).toBe('pending');
    const filled = processPending(portfolio, { ATB: 175 });
    expect(filled.orders[0]).toEqual(expect.objectContaining({ status: 'filled', filledPrice: 175 }));
    expect(filled.positions[0].quantity).toBe(10);
  });

  it('réserve les titres des ventes en attente', () => {
    const a = mustPlace(emptyPortfolio(), order(), 100).portfolio;
    const b = mustPlace(a, order({ side: 'sell', type: 'limit', limitPrice: 150, quantity: 10 }), 100).portfolio;
    expect(placeOrder(b, order({ side: 'sell', quantity: 1 }), 100)).toEqual({ error: 'shares' });
    const c = cancelOrder(b, b.orders.find((x) => x.status === 'pending')!.id);
    expect('order' in placeOrder(c, order({ side: 'sell', quantity: 1 }), 100)).toBe(true);
  });

  it('valorise le portefeuille au cours actuel', () => {
    const a = mustPlace(emptyPortfolio(), order(), 100).portfolio;
    const v = valuation(a, { ATB: 110 });
    expect(v.invested).toBeCloseTo(1100);
    expect(v.total).toBeCloseTo(a.cash + 1100);
  });
});

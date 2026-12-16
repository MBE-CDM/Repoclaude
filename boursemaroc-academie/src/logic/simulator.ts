import { SIMULATED_FEE_RATE, STARTING_CASH } from '@/data/securities';

export type Side = 'buy' | 'sell';
export type OrderType = 'market' | 'limit';

export interface Position {
  ticker: string;
  quantity: number;
  avgPrice: number;
}

export interface Order {
  id: string;
  ticker: string;
  side: Side;
  type: OrderType;
  quantity: number;
  limitPrice?: number;
  status: 'pending' | 'filled' | 'cancelled';
  createdAt: number;
  filledAt?: number;
  filledPrice?: number;
  fee?: number;
}

export interface Portfolio {
  cash: number;
  positions: Position[];
  orders: Order[];
}

export const emptyPortfolio = (): Portfolio => ({ cash: STARTING_CASH, positions: [], orders: [] });

const round2 = (n: number) => Math.round(n * 100) / 100;

export function fee(amount: number): number {
  return round2(amount * SIMULATED_FEE_RATE);
}

export function estimate(side: Side, quantity: number, price: number) {
  const gross = round2(quantity * price);
  const f = fee(gross);
  return { gross, fee: f, total: side === 'buy' ? round2(gross + f) : round2(gross - f) };
}

export type OrderError = 'quantity' | 'cash' | 'shares' | 'limit';

export function validate(p: Portfolio, o: Pick<Order, 'ticker' | 'side' | 'type' | 'quantity' | 'limitPrice'>, price: number): OrderError | null {
  if (!Number.isInteger(o.quantity) || o.quantity <= 0) return 'quantity';
  if (o.type === 'limit' && !(o.limitPrice && o.limitPrice > 0)) return 'limit';
  const ref = o.type === 'limit' ? o.limitPrice! : price;
  if (o.side === 'buy') {
    if (estimate('buy', o.quantity, ref).total > p.cash + 1e-9) return 'cash';
  } else {
    const pos = p.positions.find((x) => x.ticker === o.ticker);
    const reserved = p.orders
      .filter((x) => x.status === 'pending' && x.side === 'sell' && x.ticker === o.ticker)
      .reduce((s, x) => s + x.quantity, 0);
    if (!pos || pos.quantity - reserved < o.quantity) return 'shares';
  }
  return null;
}

/** Applique l'exécution d'un ordre au prix donné. Renvoie un nouveau portefeuille. */
function fill(p: Portfolio, order: Order, price: number, now: number): Portfolio {
  const e = estimate(order.side, order.quantity, price);
  let positions = p.positions.map((x) => ({ ...x }));
  let pos = positions.find((x) => x.ticker === order.ticker);
  let cash = p.cash;
  if (order.side === 'buy') {
    if (e.total > cash + 1e-9) {
      return { ...p, orders: p.orders.map((x) => (x.id === order.id ? { ...x, status: 'cancelled' } : x)) };
    }
    cash = round2(cash - e.total);
    if (pos) {
      const q = pos.quantity + order.quantity;
      pos.avgPrice = round2((pos.avgPrice * pos.quantity + price * order.quantity) / q);
      pos.quantity = q;
    } else {
      positions.push({ ticker: order.ticker, quantity: order.quantity, avgPrice: price });
    }
  } else {
    if (!pos || pos.quantity < order.quantity) {
      return { ...p, orders: p.orders.map((x) => (x.id === order.id ? { ...x, status: 'cancelled' } : x)) };
    }
    cash = round2(cash + e.total);
    pos.quantity -= order.quantity;
    if (pos.quantity === 0) positions = positions.filter((x) => x !== pos);
  }
  const filled: Order = { ...order, status: 'filled', filledAt: now, filledPrice: price, fee: e.fee };
  const orders = p.orders.some((x) => x.id === order.id)
    ? p.orders.map((x) => (x.id === order.id ? filled : x))
    : [filled, ...p.orders];
  return { cash, positions, orders };
}

/** Passe un ordre : un ordre au marché est exécuté tout de suite ; un ordre limité attend si la limite n'est pas atteinte. */
export function placeOrder(
  p: Portfolio,
  input: Pick<Order, 'ticker' | 'side' | 'type' | 'quantity' | 'limitPrice'>,
  price: number,
  now = Date.now(),
  id = `${now}-${Math.random().toString(36).slice(2, 8)}`,
): { portfolio: Portfolio; order: Order } | { error: OrderError } {
  const err = validate(p, input, price);
  if (err) return { error: err };
  const order: Order = { ...input, id, status: 'pending', createdAt: now };
  if (input.type === 'market' || limitReached(order, price)) {
    const portfolio = fill(p, order, execPrice(order, price), now);
    return { portfolio, order: portfolio.orders[0] };
  }
  return { portfolio: { ...p, orders: [order, ...p.orders] }, order };
}

/** Prix d'exécution : le cours pour un ordre au marché ; pour un ordre limité, jamais moins bon que la limite. */
export function execPrice(o: Pick<Order, 'type' | 'side' | 'limitPrice'>, price: number): number {
  if (o.type === 'market' || !o.limitPrice) return price;
  return o.side === 'buy' ? Math.min(price, o.limitPrice) : Math.max(price, o.limitPrice);
}

export function limitReached(o: Order, price: number): boolean {
  if (o.type !== 'limit' || !o.limitPrice) return false;
  return o.side === 'buy' ? price <= o.limitPrice : price >= o.limitPrice;
}

/** À appeler quand les cours fictifs changent : exécute les ordres limités dont la condition est remplie. */
export function processPending(p: Portfolio, prices: Record<string, number>, now = Date.now()): Portfolio {
  let out = p;
  for (const o of p.orders) {
    if (o.status !== 'pending') continue;
    const price = prices[o.ticker];
    if (price !== undefined && limitReached(o, price)) out = fill(out, o, execPrice(o, price), now);
  }
  return out;
}

export function cancelOrder(p: Portfolio, id: string): Portfolio {
  return { ...p, orders: p.orders.map((o) => (o.id === id && o.status === 'pending' ? { ...o, status: 'cancelled' } : o)) };
}

export function valuation(p: Portfolio, prices: Record<string, number>) {
  const invested = round2(p.positions.reduce((s, x) => s + x.quantity * (prices[x.ticker] ?? x.avgPrice), 0));
  const total = round2(p.cash + invested);
  return { cash: p.cash, invested, total, performance: (total - STARTING_CASH) / STARTING_CASH };
}

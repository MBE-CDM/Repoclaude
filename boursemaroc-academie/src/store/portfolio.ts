import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { cancelOrder, emptyPortfolio, placeOrder, processPending, type Order, type OrderError, type Portfolio } from '@/logic/simulator';
import { persistStorage } from './storage';

interface PortfolioState extends Portfolio {
  resets: number;
  place: (input: Pick<Order, 'ticker' | 'side' | 'type' | 'quantity' | 'limitPrice'>, price: number) => { order: Order } | { error: OrderError };
  sync: (prices: Record<string, number>) => void;
  cancel: (id: string) => void;
  resetPortfolio: () => void;
}

export const usePortfolio = create<PortfolioState>()(
  persist(
    (set, get) => ({
      ...emptyPortfolio(),
      resets: 0,
      place: (input, price) => {
        const { cash, positions, orders } = get();
        const r = placeOrder({ cash, positions, orders }, input, price);
        if ('error' in r) return r;
        set(r.portfolio);
        return { order: r.order };
      },
      sync: (prices) => {
        const { cash, positions, orders } = get();
        if (!orders.some((o) => o.status === 'pending')) return;
        set(processPending({ cash, positions, orders }, prices));
      },
      cancel: (id) => {
        const { cash, positions, orders } = get();
        set(cancelOrder({ cash, positions, orders }, id));
      },
      resetPortfolio: () => set({ ...emptyPortfolio(), resets: get().resets + 1 }),
    }),
    { name: 'bma-portfolio', storage: persistStorage },
  ),
);

import { useEffect, useMemo, useState } from 'react';
import { SECURITIES } from '@/data/securities';
import { dailyChange, dayIndex, livePrice, priceHistory } from '@/logic/market';
import { usePortfolio } from '@/store/portfolio';

/** Cours fictifs, rafraîchis toutes les 30 secondes ; les ordres limités en attente sont exécutés si besoin. */
export function useLivePrices() {
  const [now, setNow] = useState(Date.now());
  const sync = usePortfolio((s) => s.sync);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const prices = useMemo(() => Object.fromEntries(SECURITIES.map((s) => [s.ticker, livePrice(s, now)])), [now]);
  useEffect(() => {
    sync(prices);
  }, [prices, sync]);
  return prices;
}

export function useHistory(ticker: string, days = 90) {
  return useMemo(() => {
    const sec = SECURITIES.find((s) => s.ticker === ticker);
    if (!sec) return { history: [] as number[], change: 0 };
    const d = dayIndex();
    const h = priceHistory(sec, d);
    return { history: h.slice(-days), change: dailyChange(sec, d) };
  }, [ticker, days]);
}

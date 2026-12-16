import { SECURITIES } from '@/data/securities';
import { dayIndex, livePrice, priceHistory, priceOn } from '@/logic/market';

describe('marché fictif', () => {
  const sec = SECURITIES[0];

  it('est déterministe', () => {
    expect(priceHistory(sec, 50)).toEqual(priceHistory(sec, 50));
    expect(priceOn(sec, 40)).toBe(priceHistory(sec, 50)[40 - (50 - priceHistory(sec, 50).length + 1)]);
  });

  it('reste positif et cohérent', () => {
    for (const s of SECURITIES) {
      const h = priceHistory(s, 400);
      expect(h.every((p) => p > 0 && Number.isFinite(p))).toBe(true);
    }
  });

  it('donne un cours instantané proche de la clôture du jour', () => {
    const now = Date.UTC(2026, 11, 16, 12);
    const p = livePrice(sec, now);
    const close = priceOn(sec, dayIndex(now));
    expect(Math.abs(p - close) / close).toBeLessThan(0.1);
  });
});

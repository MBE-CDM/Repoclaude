import { BADGES, displayedStreak, levelFor, nextStreak, quizPassed } from '@/logic/gamification';

describe('gamification', () => {
  it('fait progresser la série jour après jour', () => {
    expect(nextStreak(0, null, '2026-12-16')).toBe(1);
    expect(nextStreak(3, '2026-12-15', '2026-12-16')).toBe(4);
    expect(nextStreak(3, '2026-12-16', '2026-12-16')).toBe(3);
    expect(nextStreak(3, '2026-12-13', '2026-12-16')).toBe(1);
  });

  it('gère le passage de mois et d’année', () => {
    expect(nextStreak(5, '2026-12-31', '2027-01-01')).toBe(6);
    expect(nextStreak(5, '2026-02-28', '2026-03-01')).toBe(6);
  });

  it('affiche 0 si la série est rompue', () => {
    expect(displayedStreak(5, '2026-12-10', '2026-12-16')).toBe(0);
    expect(displayedStreak(5, '2026-12-15', '2026-12-16')).toBe(5);
  });

  it('réussit un quiz à partir de 80 %', () => {
    expect(quizPassed(4, 5)).toBe(true);
    expect(quizPassed(3, 5)).toBe(false);
    expect(quizPassed(0, 0)).toBe(false);
  });

  it('calcule le niveau', () => {
    expect(levelFor(0).level).toBe(1);
    const l = levelFor(1_000_000);
    expect(l.progress).toBe(1);
    expect(l.toNext).toBe(0);
  });

  it('attribue les badges', () => {
    const ctx = { completedLessons: 1, perfectQuizzes: 0, passedModules: ['m1'], bestStreak: 7, filledOrders: 0, sectorsHeld: 4, totalModules: 8 };
    const got = BADGES.filter((b) => b.earned(ctx)).map((b) => b.id);
    expect(got).toEqual(['first-steps', 'streak-7', 'diversified']);
  });
});

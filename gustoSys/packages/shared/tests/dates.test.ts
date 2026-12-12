import { describe, expect, it } from 'vitest';
import { debutJourParis, formatDate, formatDateHeure, heureParis, jourParis, jourSemaineParis } from '../src';

describe('Dates Europe/Paris', () => {
  it('jour comptable à Paris', () => {
    expect(jourParis(new Date('2026-12-12T23:30:00Z'))).toBe('2026-12-13');
    expect(jourParis(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
  });
  it('formats JJ/MM/AAAA', () => {
    expect(formatDate(new Date('2026-12-12T10:00:00Z'))).toBe('12/12/2026');
    expect(formatDateHeure(new Date('2026-12-12T18:42:00Z'))).toBe('12/12/2026 19:42');
  });
  it('heure et jour de semaine', () => {
    expect(heureParis(new Date('2026-12-12T11:00:00Z'))).toBe(12);
    expect(jourSemaineParis(new Date('2026-12-12T11:00:00Z'))).toBe(6);
  });
  it('minuit à Paris, hiver comme été', () => {
    expect(debutJourParis('2026-12-12').toISOString()).toBe('2026-12-11T23:00:00.000Z');
    expect(debutJourParis('2026-07-01').toISOString()).toBe('2026-06-30T22:00:00.000Z');
  });
});

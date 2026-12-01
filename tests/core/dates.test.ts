import { describe, expect, it } from 'vitest';
import { addDays, diffDays, toDay } from '../../src/core/dates';

describe('dates', () => {
  it('toDay utilise la date locale, pas UTC', () => {
    expect(toDay(new Date(2026, 11, 1, 23, 59))).toBe('2026-12-01');
  });
  it('addDays gère les fins de mois, d\'année, bissextile et heure d\'été', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
  });
  it('diffDays donne b moins a', () => {
    expect(diffDays('2026-12-01', '2026-12-09')).toBe(8);
    expect(diffDays('2026-12-09', '2026-12-01')).toBe(-8);
  });
});

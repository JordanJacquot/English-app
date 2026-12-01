import { describe, expect, it } from 'vitest';
import { INTERVALS, KNOWN_INTERVAL, firstSeen, isDue, review } from '../../src/core/srs';

const d = '2026-12-01';

describe('révision automatique', () => {
  it('expose les délais prévus', () => {
    expect(INTERVALS).toEqual([1, 2, 4, 8, 16]);
    expect(KNOWN_INTERVAL).toBe(30);
  });

  it('un mot vu pour la première fois est à revoir demain', () => {
    expect(firstSeen(d)).toEqual({ level: 1, due: '2026-12-02', known: false });
  });

  it("une bonne réponse monte d'un niveau avec le délai du nouveau niveau", () => {
    expect(review({ level: 1, due: d, known: false }, true, d)).toEqual({ level: 2, due: '2026-12-03', known: false });
    expect(review({ level: 2, due: d, known: false }, true, d)).toEqual({ level: 3, due: '2026-12-05', known: false });
    expect(review({ level: 3, due: d, known: false }, true, d)).toEqual({ level: 4, due: '2026-12-09', known: false });
    expect(review({ level: 4, due: d, known: false }, true, d)).toEqual({ level: 5, due: '2026-12-17', known: false });
  });

  it('une bonne réponse au niveau 5 rend le mot connu, à revoir dans 30 jours', () => {
    expect(review({ level: 5, due: d, known: false }, true, d)).toEqual({ level: 5, due: '2026-12-31', known: true });
    expect(review({ level: 5, due: d, known: true }, true, d)).toEqual({ level: 5, due: '2026-12-31', known: true });
  });

  it('une erreur ramène au niveau 1, à revoir demain', () => {
    expect(review({ level: 5, due: d, known: true }, false, d)).toEqual({ level: 1, due: '2026-12-02', known: false });
    expect(review({ level: 3, due: d, known: false }, false, d)).toEqual({ level: 1, due: '2026-12-02', known: false });
  });

  it('isDue : après une longue absence, le mot est à revoir', () => {
    expect(isDue({ level: 2, due: '2026-12-01', known: false }, '2027-02-01')).toBe(true);
  });

  it("isDue : si la date recule, le mot n'est pas à revoir", () => {
    expect(isDue({ level: 2, due: '2026-12-05', known: false }, '2026-12-01')).toBe(false);
  });

  it('isDue : le jour même, le mot est à revoir', () => {
    expect(isDue({ level: 1, due: d, known: false }, d)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { INTERVALS, KNOWN_INTERVAL, firstSeen, isDue, review, type ItemState } from '../../src/core/srs';

const d = '2026-12-01';

/** Un état sans erreur en cours ni dernier exercice. */
const st = (level: ItemState['level'], due: string, known = false): ItemState => ({
  level,
  due,
  known,
  misses: 0,
  last: null,
});

describe('révision automatique', () => {
  it('expose les délais prévus', () => {
    expect(INTERVALS).toEqual([1, 2, 4, 8, 16]);
    expect(KNOWN_INTERVAL).toBe(30);
  });

  it('un mot vu pour la première fois est à revoir demain, sans erreur ni dernier exercice', () => {
    expect(firstSeen(d)).toEqual({ level: 1, due: '2026-12-02', known: false, misses: 0, last: null });
  });

  it("une bonne réponse monte d'un niveau avec le délai du nouveau niveau", () => {
    expect(review(st(1, d), true, d)).toEqual(st(2, '2026-12-03'));
    expect(review(st(2, d), true, d)).toEqual(st(3, '2026-12-05'));
    expect(review(st(3, d), true, d)).toEqual(st(4, '2026-12-09'));
    expect(review(st(4, d), true, d)).toEqual(st(5, '2026-12-17'));
  });

  it('une bonne réponse au niveau 5 rend le mot connu, à revoir dans 30 jours', () => {
    expect(review(st(5, d), true, d)).toEqual(st(5, '2026-12-31', true));
    expect(review(st(5, d, true), true, d)).toEqual(st(5, '2026-12-31', true));
  });

  it('une erreur ramène au niveau 1, à revoir demain', () => {
    expect(review(st(5, d, true), false, d)).toEqual(st(1, '2026-12-02'));
    expect(review(st(3, d), false, d)).toEqual(st(1, '2026-12-02'));
  });

  it('les erreurs en cours et le dernier exercice passent tels quels, réussite ou erreur', () => {
    const s: ItemState = { ...st(3, d), misses: 2, last: 'gap' };
    for (const correct of [true, false]) {
      const out = review(s, correct, d);
      expect(out.misses).toBe(2);
      expect(out.last).toBe('gap');
    }
  });

  it('isDue : après une longue absence, le mot est à revoir', () => {
    expect(isDue(st(2, '2026-12-01'), '2027-02-01')).toBe(true);
  });

  it("isDue : si la date recule, le mot n'est pas à revoir", () => {
    expect(isDue(st(2, '2026-12-05'), '2026-12-01')).toBe(false);
  });

  it('isDue : le jour même, le mot est à revoir', () => {
    expect(isDue(st(1, d), d)).toBe(true);
  });
});

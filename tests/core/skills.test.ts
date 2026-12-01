import { describe, expect, it } from 'vitest';
import { SKILLS, SKILL_OF, SKILL_WINDOW, isDifficult, recordSkill, skillLevel } from '../../src/core/skills';

describe('compétences', () => {
  it('les quatre compétences et les cartes qui les nourrissent', () => {
    expect([...SKILLS]).toEqual(['ecoute', 'lecture', 'ecriture', 'parole']);
    expect(SKILL_OF).toEqual({
      listen: 'ecoute',
      hear: 'ecoute',
      reply: 'ecoute',
      recognize: 'lecture',
      truefalse: 'lecture',
      gap: 'lecture',
      translate: 'ecriture',
      order: 'ecriture',
      build: 'ecriture',
      spell: 'ecriture',
      speak: 'parole',
    });
    for (const t of ['discover', 'scene', 'match', 'memory'] as const) expect(SKILL_OF[t]).toBeUndefined();
  });

  it('un essai ajoute 1 ou 0 à la fin', () => {
    expect(recordSkill('', true)).toBe('1');
    expect(recordSkill('1', false)).toBe('10');
    expect(recordSkill('10', true)).toBe('101');
  });

  it('garde seulement les 40 derniers essais', () => {
    expect(SKILL_WINDOW).toBe(40);
    let h = '';
    for (let i = 0; i < 45; i++) h = recordSkill(h, i % 2 === 0);
    expect(h).toHaveLength(40);
    // Le 45e essai (rang 44, pair) est le dernier ; les 5 premiers sont sortis.
    expect(h).toBe('01'.repeat(20));
    expect(recordSkill('0'.repeat(40), true)).toBe('0'.repeat(39) + '1');
  });

  it('niveau 0 tant qu’il y a moins de 4 essais', () => {
    for (const h of ['', '1', '11', '111', '000']) expect(skillLevel(h)).toBe(0);
    expect(skillLevel('1111')).toBe(5);
    expect(skillLevel('0000')).toBe(1);
  });

  it('niveaux selon la part de réussites : moins de 40, 60, 75, 90 %, puis 5', () => {
    const h = (right: number, total: number): string => '1'.repeat(right) + '0'.repeat(total - right);
    expect(skillLevel(h(15, 40))).toBe(1); // 37,5 %
    expect(skillLevel(h(16, 40))).toBe(2); // 40 %
    expect(skillLevel(h(23, 40))).toBe(2); // 57,5 %
    expect(skillLevel(h(24, 40))).toBe(3); // 60 %
    expect(skillLevel(h(29, 40))).toBe(3); // 72,5 %
    expect(skillLevel(h(30, 40))).toBe(4); // 75 %
    expect(skillLevel(h(35, 40))).toBe(4); // 87,5 %
    expect(skillLevel(h(36, 40))).toBe(5); // 90 %
    expect(skillLevel(h(40, 40))).toBe(5);
    expect(skillLevel('1100')).toBe(2); // 50 %
    expect(skillLevel('1110')).toBe(4); // 75 %
  });

  it('un mot est difficile à partir de 2 erreurs non rattrapées', () => {
    const s = (misses: number) => ({ level: 1 as const, due: '2026-12-01', known: false, misses, last: null });
    expect(isDifficult(s(0))).toBe(false);
    expect(isDifficult(s(1))).toBe(false);
    expect(isDifficult(s(2))).toBe(true);
    expect(isDifficult(s(5))).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { allLessons } from '../../src/content/index';
import { PATTERNS, patternsOf, sentence } from '../../src/content/patterns/index';
import type { Pattern } from '../../src/content/patterns/types';

const norm = (text: string): string => text.trim().toLowerCase();
const SLOT = '{x}';
const count = (text: string, part: string): number => text.split(part).length - 1;
const lastMark = (text: string): string => {
  const last = text.at(-1) ?? '';
  return '.?!'.includes(last) ? last : '';
};

/** Les phrases complètes d'un modèle, une par morceau. */
const sentencesOf = (pattern: Pattern): { en: string; fr: string }[] =>
  pattern.fillers.map((filler) => sentence(pattern, filler));

/** Tous les textes d'un modèle : identifiants, phrase à trous et morceaux. */
const textsOf = (pattern: Pattern): string[] => [
  pattern.id,
  pattern.lessonId,
  pattern.en,
  pattern.fr,
  ...pattern.fillers.flatMap((filler) => [filler.en, filler.fr]),
];

describe('les phrases modèles', () => {
  it('les identifiants sont uniques et suivent la leçon : tN-lK-pM', () => {
    const ids = PATTERNS.map((pattern) => pattern.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const pattern of PATTERNS) {
      expect(pattern.id).toMatch(/^t[1-9][0-9]*-l[1-9][0-9]*-p[1-9][0-9]*$/);
      expect(pattern.id.startsWith(`${pattern.lessonId}-p`), pattern.id).toBe(true);
    }
  });

  it('chaque modèle appartient à une leçon qui existe', () => {
    const lessonIds = new Set(allLessons().map((lesson) => lesson.id));
    for (const pattern of PATTERNS) expect(lessonIds.has(pattern.lessonId), pattern.id).toBe(true);
  });

  it('chaque leçon a un ou deux modèles, numérotés p1 puis p2, au moins trente en tout', () => {
    for (const lesson of allLessons()) {
      const ids = PATTERNS.filter((pattern) => pattern.lessonId === lesson.id).map((pattern) => pattern.id);
      expect(ids.length, lesson.id).toBeGreaterThanOrEqual(1);
      expect(ids.length, lesson.id).toBeLessThanOrEqual(2);
      expect(ids, lesson.id).toEqual(ids.map((_, index) => `${lesson.id}-p${index + 1}`));
    }
    expect(PATTERNS.length).toBeGreaterThanOrEqual(30);
  });

  it('les modèles sont dans l\'ordre du programme', () => {
    const order = allLessons().map((lesson) => lesson.id);
    const ranks = PATTERNS.map((pattern) => order.indexOf(pattern.lessonId));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('l\'emplacement {x} est une fois en anglais et une fois en français, jamais dans un morceau', () => {
    for (const pattern of PATTERNS) {
      expect(count(pattern.en, SLOT), pattern.id).toBe(1);
      expect(count(pattern.fr, SLOT), pattern.id).toBe(1);
      for (const filler of pattern.fillers) {
        expect(count(filler.en + filler.fr, SLOT), pattern.id).toBe(0);
      }
    }
  });

  it('3 à 5 morceaux, deux à deux différents en anglais et en français', () => {
    for (const pattern of PATTERNS) {
      expect(pattern.fillers.length, pattern.id).toBeGreaterThanOrEqual(3);
      expect(pattern.fillers.length, pattern.id).toBeLessThanOrEqual(5);
      const sentences = sentencesOf(pattern);
      expect(new Set(sentences.map((s) => norm(s.en))).size, pattern.id).toBe(sentences.length);
      expect(new Set(sentences.map((s) => norm(s.fr))).size, pattern.id).toBe(sentences.length);
    }
  });

  it('chaque phrase complète a 3 à 7 mots anglais', () => {
    for (const pattern of PATTERNS) {
      for (const { en } of sentencesOf(pattern)) {
        const words = en.split(' ').length;
        expect(words, `${pattern.id} : ${en}`).toBeGreaterThanOrEqual(3);
        expect(words, `${pattern.id} : ${en}`).toBeLessThanOrEqual(7);
      }
    }
  });

  it('chaque phrase commence par une majuscule, sans double espace, espace avant , ou ., ni double ponctuation', () => {
    for (const pattern of PATTERNS) {
      for (const built of sentencesOf(pattern)) {
        for (const text of [built.en, built.fr]) {
          expect(text, pattern.id).toBe(text.trim());
          expect(text, pattern.id).not.toContain('  ');
          expect(text, pattern.id).not.toMatch(/ [,.]/);
          expect(text, pattern.id).not.toMatch(/[,.?!] ?[,.?!]/);
          expect(text.charAt(0), `${pattern.id} : ${text}`).toBe(text.charAt(0).toUpperCase());
          expect(text.charAt(0), `${pattern.id} : ${text}`).not.toBe(text.charAt(0).toLowerCase());
        }
      }
    }
  });

  it('le français finit comme l\'anglais, avec une espace avant ? et !', () => {
    for (const pattern of PATTERNS) {
      for (const built of sentencesOf(pattern)) {
        expect(lastMark(built.en), `${pattern.id} : ${built.en}`).not.toBe('');
        expect(lastMark(built.fr), `${pattern.id} : ${built.fr}`).toBe(lastMark(built.en));
        expect(built.fr, `${pattern.id} : ${built.fr}`).not.toMatch(/[^  ][?!]/);
      }
    }
  });

  it('tous les textes sont remplis, sans espace au début ni à la fin, sans tiret long', () => {
    for (const pattern of PATTERNS) {
      for (const text of textsOf(pattern)) {
        expect(text, pattern.id).not.toBe('');
        expect(text, pattern.id).toBe(text.trim());
        expect(text, pattern.id).not.toMatch(/[\u2013\u2014]/);
      }
    }
  });

  it('au moins la moitié des phrases d\'un modèle ne sont pas déjà apprises telles quelles', () => {
    const taught = new Set(allLessons().flatMap((lesson) => lesson.items.map((item) => norm(item.en))));
    for (const pattern of PATTERNS) {
      const known = sentencesOf(pattern).filter((s) => taught.has(norm(s.en))).length;
      expect(known * 2, pattern.id).toBeLessThanOrEqual(pattern.fillers.length);
    }
  });
});

describe('recherche des phrases modèles', () => {
  const SAMPLE: Pattern = {
    id: 'essai-p1',
    lessonId: 'essai',
    en: 'I would like {x}, please.',
    fr: "Je voudrais {x}, s'il vous plaît.",
    fillers: [{ en: 'a tea', fr: 'un thé' }],
  };

  it('sentence met le morceau à la place de {x}, dans les deux langues', () => {
    expect(sentence(SAMPLE, { en: 'water', fr: "de l'eau" })).toEqual({
      en: 'I would like water, please.',
      fr: "Je voudrais de l'eau, s'il vous plaît.",
    });
  });

  it('patternsOf rend les modèles d\'une leçon dans l\'ordre, ou rien', () => {
    for (const lesson of allLessons()) {
      expect(patternsOf(lesson.id)).toEqual(PATTERNS.filter((pattern) => pattern.lessonId === lesson.id));
    }
    expect(patternsOf('t1-l1').map((pattern) => pattern.id)[0]).toBe('t1-l1-p1');
    expect(patternsOf('inconnue')).toEqual([]);
  });
});

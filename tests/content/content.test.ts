import { describe, expect, it } from 'vitest';
import { THEMES, allLessons, findItem, lessonOf, tokens } from '../../src/content/index';
import type { Item } from '../../src/content/types';
import { pickChoices } from '../../src/core/choices';
import { seeded } from '../helpers/rng';

const THEME_ID = /^t[1-9][0-9]*$/;
const LESSON_ID = /^t[1-9][0-9]*-l[1-9][0-9]*$/;
const ITEM_ID = /^t[1-9][0-9]*-l[1-9][0-9]*-[a-z0-9]+(-[a-z0-9]+)*$/;

const allItems = (): Item[] => allLessons().flatMap((lesson) => lesson.items);
const wordCount = (item: Item): number => tokens(item).length;
const norm = (text: string): string => text.trim().toLowerCase();

describe('contenu', () => {
  it('il y a au moins un thème', () => {
    expect(THEMES.length).toBeGreaterThan(0);
  });

  it('le programme a 6 thèmes, de t1 à t6 dans l\'ordre', () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(['t1', 't2', 't3', 't4', 't5', 't6']);
  });

  it('aucun double espace dans en, fr et say', () => {
    for (const item of allItems()) {
      for (const text of [item.en, item.fr, item.say]) {
        expect(text, item.id).not.toContain('  ');
      }
    }
  });

  it('dans tout le programme, pas deux anglais ni deux français identiques', () => {
    for (const field of ['en', 'fr'] as const) {
      const seen = new Map<string, string>();
      for (const item of allItems()) {
        const key = norm(item[field]);
        expect(seen.get(key), `${item.id} : ${field} déjà pris par ${seen.get(key)}`).toBeUndefined();
        seen.set(key, item.id);
      }
    }
  });

  it('chaque élément donne 3 choix distincts, dans les deux sens', () => {
    const rng = seeded(12);
    for (const item of allItems()) {
      for (const field of ['fr', 'en'] as const) {
        const choices = pickChoices(item, field, rng);
        expect(choices, `${item.id} ${field}`).toHaveLength(3);
        expect(new Set(choices.map(norm)).size, `${item.id} ${field}`).toBe(3);
        expect(choices, `${item.id} ${field}`).toContain(item[field]);
      }
    }
  });

  it('chaque thème a 5 leçons, chaque leçon entre 6 et 8 éléments', () => {
    for (const theme of THEMES) {
      expect(theme.lessons, theme.id).toHaveLength(5);
      for (const lesson of theme.lessons) {
        expect(lesson.items.length, lesson.id).toBeGreaterThanOrEqual(6);
        expect(lesson.items.length, lesson.id).toBeLessThanOrEqual(8);
      }
    }
  });

  it('les identifiants sont uniques, respectent le motif et concordent avec leur parent', () => {
    const seen = new Set<string>();
    const remember = (id: string) => {
      expect(seen.has(id), `identifiant en double : ${id}`).toBe(false);
      seen.add(id);
    };
    for (const theme of THEMES) {
      expect(theme.id).toMatch(THEME_ID);
      expect(theme.title.trim(), theme.id).not.toBe('');
      remember(theme.id);
      for (const lesson of theme.lessons) {
        expect(lesson.id).toMatch(LESSON_ID);
        expect(lesson.themeId, lesson.id).toBe(theme.id);
        expect(lesson.id.startsWith(`${theme.id}-`), lesson.id).toBe(true);
        expect(lesson.title.trim(), lesson.id).not.toBe('');
        remember(lesson.id);
        for (const item of lesson.items) {
          expect(item.id).toMatch(ITEM_ID);
          expect(item.id.startsWith(`${lesson.id}-`), item.id).toBe(true);
          remember(item.id);
        }
      }
    }
  });

  it('en, fr et say sont remplis, sans espace au début ni à la fin', () => {
    for (const item of allItems()) {
      for (const text of [item.en, item.fr, item.say]) {
        expect(text, item.id).not.toBe('');
        expect(text, item.id).toBe(text.trim());
      }
    }
  });

  it('aucun texte ne contient de tiret long', () => {
    const texts = THEMES.flatMap((theme) => [
      theme.title,
      ...theme.lessons.flatMap((lesson) => [
        lesson.title,
        ...lesson.items.flatMap((item) => [item.id, item.en, item.fr, item.say]),
      ]),
    ]);
    for (const text of texts) {
      expect(text).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('dans une leçon, pas deux français ni deux anglais identiques', () => {
    for (const lesson of allLessons()) {
      const fr = lesson.items.map((item) => item.fr);
      const en = lesson.items.map((item) => item.en);
      expect(new Set(fr).size, lesson.id).toBe(fr.length);
      expect(new Set(en).size, lesson.id).toBe(en.length);
    }
  });

  it('une phrase a de 3 à 7 mots, un mot en a moins de 3', () => {
    for (const item of allItems()) {
      const count = wordCount(item);
      expect(item.kind, item.id).toBe(count >= 3 ? 'phrase' : 'word');
      if (item.kind === 'phrase') expect(count, item.id).toBeLessThanOrEqual(7);
    }
  });

  it('tokens coupe l\'anglais aux espaces, ponctuation comprise', () => {
    const item: Item = { id: 'essai', en: "I don't understand.", fr: 'Je ne comprends pas.', say: 'x', kind: 'phrase' };
    expect(tokens(item)).toEqual(['I', "don't", 'understand.']);
  });
});

describe('recherche dans le contenu', () => {
  it('allLessons met toutes les leçons à plat, dans l\'ordre du programme', () => {
    const expected = THEMES.flatMap((theme) => theme.lessons.map((lesson) => lesson.id));
    expect(allLessons().map((lesson) => lesson.id)).toEqual(expected);
  });

  it('le thème 1 est « Premiers mots » avec ses 5 leçons dans l\'ordre', () => {
    expect(THEMES[0]?.id).toBe('t1');
    expect(THEMES[0]?.title).toBe('Premiers mots');
    expect(THEMES[0]?.lessons.map((lesson) => lesson.title)).toEqual([
      'Bonjour et au revoir',
      "Merci et s'il vous plaît",
      'Oui, non, peut-être',
      'Moi, toi, nous',
      'Je ne comprends pas',
    ]);
  });

  it('findItem et lessonOf retrouvent un élément et sa leçon', () => {
    expect(findItem('t1-l1-hello')?.en).toBe('Hello');
    expect(lessonOf('t1-l1-hello')?.id).toBe('t1-l1');
    for (const lesson of allLessons()) {
      for (const item of lesson.items) {
        expect(findItem(item.id)).toBe(item);
        expect(lessonOf(item.id)).toBe(lesson);
      }
    }
  });

  it('findItem et lessonOf rendent undefined pour un identifiant inconnu', () => {
    expect(findItem('t1-l1-inconnu')).toBeUndefined();
    expect(lessonOf('t1-l1-inconnu')).toBeUndefined();
  });
});

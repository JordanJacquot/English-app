import { describe, expect, it } from 'vitest';
import { pickChoices } from '../../src/core/choices';
import { THEMES, allLessons, lessonOf } from '../../src/content';
import type { Item } from '../../src/content/types';
import { seeded } from '../helpers/rng';

const norm = (s: string): string => s.trim().toLowerCase();
const everyItem: Item[] = allLessons().flatMap((l) => l.items);
const fields = ['fr', 'en'] as const;

/** Textes distincts (après normalisation) d'une liste d'éléments, sans le bon. */
function otherTexts(items: Item[], item: Item, field: 'fr' | 'en'): Set<string> {
  return new Set(items.map((i) => norm(i[field])).filter((t) => t !== norm(item[field])));
}

describe('choix multiples', () => {
  it('donne 3 textes distincts dont le bon, pour chaque élément et chaque sens', () => {
    const rng = seeded(1);
    for (const item of everyItem) {
      for (const field of fields) {
        const choices = pickChoices(item, field, rng);
        expect(choices).toHaveLength(3);
        expect(new Set(choices.map(norm)).size).toBe(3);
        expect(choices).toContain(item[field]);
      }
    }
  });

  it('jamais une mauvaise réponse égale à la bonne', () => {
    const rng = seeded(2);
    for (const item of everyItem) {
      for (const field of fields) {
        const wrong = pickChoices(item, field, rng).filter((c) => c !== item[field]);
        expect(wrong).toHaveLength(2);
        for (const w of wrong) expect(norm(w)).not.toBe(norm(item[field]));
      }
    }
  });

  it('même résultat à graine égale', () => {
    for (const item of everyItem) {
      expect(pickChoices(item, 'fr', seeded(42))).toEqual(pickChoices(item, 'fr', seeded(42)));
    }
  });

  it('mélange la place de la bonne réponse', () => {
    const rng = seeded(7);
    const item = everyItem[0];
    const places = new Set<number>();
    for (let i = 0; i < 50; i++) places.add(pickChoices(item, 'fr', rng).indexOf(item.fr));
    expect(places.size).toBe(3);
  });

  it('prend les mauvaises réponses dans la même leçon et de même sorte quand il y en a assez', () => {
    const rng = seeded(3);
    for (const item of everyItem) {
      const lesson = lessonOf(item.id)!;
      for (const field of fields) {
        const sameKind = otherTexts(lesson.items.filter((i) => i.kind === item.kind), item, field);
        const sameLesson = otherTexts(lesson.items, item, field);
        const wrong = pickChoices(item, field, rng).filter((c) => c !== item[field]).map(norm);
        if (sameKind.size >= 2) {
          for (const w of wrong) expect(sameKind.has(w)).toBe(true);
        } else if (sameLesson.size >= 2) {
          for (const w of wrong) expect(sameLesson.has(w)).toBe(true);
        }
      }
    }
  });

  it('va chercher dans le même thème quand la leçon ne suffit pas', () => {
    const theme = THEMES[0];
    const lesson = theme.lessons[0];
    // Une leçon réduite à un seul élément : les mauvaises réponses viennent du reste du thème.
    const lonely: Item = { ...lesson.items[0], id: 'essai-seul', en: 'Zzz', fr: 'Zzz' };
    const original = lesson.items;
    lesson.items = [lonely];
    try {
      const themeTexts = new Set(
        theme.lessons.flatMap((l) => l.items).map((i) => norm(i.fr)),
      );
      const wrong = pickChoices(lonely, 'fr', seeded(5)).filter((c) => c !== lonely.fr);
      expect(wrong).toHaveLength(2);
      for (const w of wrong) expect(themeTexts.has(norm(w))).toBe(true);
    } finally {
      lesson.items = original;
    }
  });
});

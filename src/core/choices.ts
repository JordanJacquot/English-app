import type { Item } from '../content/types';
import { THEMES, allLessons, lessonOf } from '../content';

/** Tirage entre 0 (compris) et 1 (exclu), comme Math.random. */
export type Rng = () => number;

export const CHOICE_COUNT = 3;

/** Mélange une copie de la liste (Fisher-Yates). */
export function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const norm = (text: string): string => text.trim().toLowerCase();

/**
 * 3 textes distincts, mélangés, dont item[field]. Les mauvaises réponses viennent d'abord de la même leçon et de
 * la même sorte (mot ou phrase), puis de la même leçon, puis du même thème, puis du reste du programme.
 */
export function pickChoices(item: Item, field: 'fr' | 'en', rng: Rng): string[] {
  const lesson = lessonOf(item.id);
  const theme = THEMES.find((t) => t.id === lesson?.themeId);
  const lessonItems = lesson?.items ?? [];
  const pools: Item[][] = [
    lessonItems.filter((i) => i.kind === item.kind),
    lessonItems,
    theme?.lessons.flatMap((l) => l.items) ?? [],
    allLessons().flatMap((l) => l.items),
  ];

  const right = item[field];
  const taken = new Set([norm(right)]);
  const wrong: string[] = [];
  for (const pool of pools) {
    for (const other of shuffle(pool, rng)) {
      if (wrong.length === CHOICE_COUNT - 1) break;
      const text = other[field];
      if (taken.has(norm(text))) continue;
      taken.add(norm(text));
      wrong.push(text);
    }
  }
  return shuffle([right, ...wrong], rng);
}

import type { Item, Lesson, Theme } from './types';
import { t1 } from './themes/t1';

/** Les thèmes, dans l'ordre du programme. */
export const THEMES: Theme[] = [t1];

export function allLessons(): Lesson[] {
  return THEMES.flatMap((theme) => theme.lessons);
}

export function lessonOf(itemId: string): Lesson | undefined {
  return allLessons().find((lesson) => lesson.items.some((item) => item.id === itemId));
}

export function findItem(id: string): Item | undefined {
  return lessonOf(id)?.items.find((item) => item.id === id);
}

/** Les mots de l'anglais, coupés aux espaces (la ponctuation reste collée au mot). */
export function tokens(item: Item): string[] {
  return item.en.split(' ');
}

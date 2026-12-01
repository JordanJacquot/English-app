import type { Item, Lesson, Theme } from './types';
import { t1 } from './themes/t1';
import { t2 } from './themes/t2';
import { t3 } from './themes/t3';
import { t4 } from './themes/t4';
import { t5 } from './themes/t5';
import { t6 } from './themes/t6';

/** Les thèmes, dans l'ordre du programme. */
export const THEMES: Theme[] = [t1, t2, t3, t4, t5, t6];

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

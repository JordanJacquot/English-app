import type { Pattern, PatternFiller } from './types';
import { p1 } from './p1';
import { p2 } from './p2';
import { p3 } from './p3';
import { p4 } from './p4';
import { p5 } from './p5';
import { p6 } from './p6';

/** Les phrases modèles, dans l'ordre du programme. */
export const PATTERNS: Pattern[] = [...p1, ...p2, ...p3, ...p4, ...p5, ...p6];

/** Les phrases modèles de la leçon `lessonId`, dans l'ordre. */
export function patternsOf(lessonId: string): Pattern[] {
  return PATTERNS.filter((pattern) => pattern.lessonId === lessonId);
}

/** La phrase complète : le morceau mis à la place de « {x} », en anglais et en français. */
export function sentence(pattern: Pattern, filler: PatternFiller): { en: string; fr: string } {
  return { en: pattern.en.replace('{x}', filler.en), fr: pattern.fr.replace('{x}', filler.fr) };
}

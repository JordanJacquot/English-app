import type { Dialogue } from './types';
import { d1 } from './d1';
import { d2 } from './d2';
import { d3 } from './d3';
import { d4 } from './d4';
import { d5 } from './d5';
import { d6 } from './d6';
import { s1 } from './s1';
import { s2 } from './s2';
import { s3 } from './s3';
import { s4 } from './s4';
import { s5 } from './s5';
import { s6 } from './s6';

/** Une scène par leçon : `sN` pour les leçons 1, 2 et 4, `dN` pour les leçons 3 et 5. */
const inLessonOrder = (scenes: Dialogue[], conversations: Dialogue[]): Dialogue[] => [
  scenes[0],
  scenes[1],
  conversations[0],
  scenes[2],
  conversations[1],
];

/** Les trente scènes, une par leçon, dans l'ordre du programme. */
export const DIALOGUES: Dialogue[] = [
  ...inLessonOrder(s1, d1),
  ...inLessonOrder(s2, d2),
  ...inLessonOrder(s3, d3),
  ...inLessonOrder(s4, d4),
  ...inLessonOrder(s5, d5),
  ...inLessonOrder(s6, d6),
];

/** Les scènes qui s'ouvrent quand la leçon `lessonId` est faite. */
export function dialoguesAfter(lessonId: string): Dialogue[] {
  return DIALOGUES.filter((dialogue) => dialogue.afterLesson === lessonId);
}

/**
 * Les petites conversations d'avant les scènes (les douze des leçons 3 et 5, `tN-d1` et `tN-d2`), ouvertes par la
 * leçon `lessonId` : ce sont les seules que les écrans proposent pour l'instant.
 */
export function conversationsAfter(lessonId: string): Dialogue[] {
  return dialoguesAfter(lessonId).filter((dialogue) => /-d[0-9]+$/.test(dialogue.id));
}

/** La scène de la leçon `lessonId`. */
export function sceneOf(lessonId: string): Dialogue | undefined {
  return DIALOGUES.find((dialogue) => dialogue.afterLesson === lessonId);
}

export function findDialogue(id: string): Dialogue | undefined {
  return DIALOGUES.find((dialogue) => dialogue.id === id);
}

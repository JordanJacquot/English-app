import type { Dialogue } from './types';
import { d1 } from './d1';
import { d2 } from './d2';
import { d3 } from './d3';
import { d4 } from './d4';
import { d5 } from './d5';
import { d6 } from './d6';

/** Les douze petites conversations, dans l'ordre du programme. */
export const DIALOGUES: Dialogue[] = [...d1, ...d2, ...d3, ...d4, ...d5, ...d6];

/** Les conversations qui s'ouvrent quand la leçon `lessonId` est faite. */
export function dialoguesAfter(lessonId: string): Dialogue[] {
  return DIALOGUES.filter((dialogue) => dialogue.afterLesson === lessonId);
}

export function findDialogue(id: string): Dialogue | undefined {
  return DIALOGUES.find((dialogue) => dialogue.id === id);
}

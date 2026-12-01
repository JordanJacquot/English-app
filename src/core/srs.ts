import { addDays, type Day } from './dates';

export interface ItemState {
  level: 1 | 2 | 3 | 4 | 5;
  due: Day;
  known: boolean;
}

/** Délai en jours pour les niveaux 1 à 5. */
export const INTERVALS = [1, 2, 4, 8, 16] as const;
export const KNOWN_INTERVAL = 30;

export function firstSeen(today: Day): ItemState {
  return { level: 1, due: addDays(today, INTERVALS[0]), known: false };
}

export function review(s: ItemState, correct: boolean, today: Day): ItemState {
  if (!correct) return firstSeen(today);
  if (s.level === 5) {
    return { level: 5, due: addDays(today, KNOWN_INTERVAL), known: true };
  }
  const level = (s.level + 1) as ItemState['level'];
  return { level, due: addDays(today, INTERVALS[level - 1]), known: false };
}

export function isDue(s: ItemState, today: Day): boolean {
  return s.due <= today;
}

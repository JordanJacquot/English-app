import { addDays, type Day } from './dates';
import type { CardType } from './session';

export interface ItemState {
  level: 1 | 2 | 3 | 4 | 5;
  due: Day;
  known: boolean;
  /** Erreurs pas encore rattrapées : +1 par erreur, -1 par réussite, jamais sous 0. */
  misses: number;
  /** La sorte de la dernière carte notée de ce mot, ou null. */
  last: CardType | null;
}

/** Délai en jours pour les niveaux 1 à 5. */
export const INTERVALS = [1, 2, 4, 8, 16] as const;
export const KNOWN_INTERVAL = 30;

export function firstSeen(today: Day): ItemState {
  return { level: 1, due: addDays(today, INTERVALS[0]), known: false, misses: 0, last: null };
}

/** Le nouveau niveau et la nouvelle échéance ; les erreurs en cours et le dernier exercice passent tels quels. */
export function review(s: ItemState, correct: boolean, today: Day): ItemState {
  const kept = { misses: s.misses, last: s.last };
  if (!correct) return { ...firstSeen(today), ...kept };
  if (s.level === 5) {
    return { level: 5, due: addDays(today, KNOWN_INTERVAL), known: true, ...kept };
  }
  const level = (s.level + 1) as ItemState['level'];
  return { level, due: addDays(today, INTERVALS[level - 1]), known: false, ...kept };
}

export function isDue(s: ItemState, today: Day): boolean {
  return s.due <= today;
}

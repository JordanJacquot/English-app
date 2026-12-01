import { allLessons } from '../content';
import type { Day } from './dates';
import type { Progress } from './progress';
import { firstSeen, review, type ItemState } from './srs';
import type { CardResult, CardType, SessionPlan } from './session';

/** Les cartes qui ne comptent jamais dans la note d'un élément. */
const UNSCORED: readonly CardType[] = ['discover', 'speak'];

/**
 * Reporte les résultats d'une séance. Fonction pure, toujours calculée depuis `base` (la progression au début de
 * la séance) : l'appeler plusieurs fois avec une liste qui s'allonge ne compte rien deux fois.
 */
export function applySession(
  base: Progress,
  plan: SessionPlan,
  results: CardResult[],
  today: Day,
  finished: boolean,
): Progress {
  const byItem = new Map<string, CardResult[]>();
  for (const r of results) byItem.set(r.itemId, [...(byItem.get(r.itemId) ?? []), r]);

  const items: Record<string, ItemState> = { ...base.items };
  for (const [id, list] of byItem) {
    const before = base.items[id];
    if (before === undefined) {
      if (list.some((r) => r.type === 'discover')) items[id] = firstSeen(today);
      continue;
    }
    if (!plan.scored) continue;
    const scored = list.filter((r) => !UNSCORED.includes(r.type));
    if (scored.length > 0) items[id] = review(before, scored.every((r) => r.correct), today);
  }

  const lessonsDone = [...base.lessonsDone];
  for (const lesson of allLessons()) {
    if (lessonsDone.includes(lesson.id)) continue;
    if (lesson.items.every((item) => items[item.id] !== undefined)) lessonsDone.push(lesson.id);
  }

  const daysVisited = [...base.daysVisited];
  if (results.length > 0 && !daysVisited.includes(today)) daysVisited.push(today);

  return {
    ...base,
    items,
    lessonsDone,
    daysVisited,
    lastDailyDone: finished && plan.kind === 'daily' ? today : base.lastDailyDone,
    settings: { ...base.settings },
  };
}

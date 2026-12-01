import { allLessons } from '../content';
import { findDialogue, sceneOf } from '../content/dialogues';
import type { Day } from './dates';
import { RECENT_MAX, type Progress } from './progress';
import { firstSeen, isDue, review, type ItemState } from './srs';
import { UNSCORED } from './exercises';
import type { CardResult, CardType, SessionPlan } from './session';
import { SKILLS, SKILL_OF, recordSkill, skillLevel } from './skills';

/** L'élément fabriqué d'une carte scène, comprendre, fabriquer ou répondre : jamais un élément du programme. */
const isMadeItem = (id: string): boolean => id.includes('#') || findDialogue(id) !== undefined;

/** Les cartes qui comptent pour un mot : ni découvrir, ni parler, ni les jeux, ni la scène. */
const counts = (type: CardType): boolean => !UNSCORED.includes(type) && type !== 'scene';

/**
 * Reporte les résultats d'une séance. Fonction pure, toujours calculée depuis `base` (la progression au début de
 * la séance) : l'appeler plusieurs fois avec une liste qui s'allonge ne compte rien deux fois.
 * Pour un mot du programme, chaque résultat qui compte fixe `last` ; dans une séance notée, il ajoute aussi 1 à
 * `misses` sur une erreur et retire 1 sur une réussite (jamais sous 0). Chaque résultat d'une carte de SKILL_OF
 * s'ajoute à l'historique de sa compétence, et `bestSkills` garde le meilleur niveau atteint ; une carte scène
 * ajoute sa scène à `scenesHeard`, comme une leçon faite (la même règle que `repair`).
 */
export function applySession(
  base: Progress,
  plan: SessionPlan,
  results: CardResult[],
  today: Day,
  finished: boolean,
): Progress {
  const inPlan = new Set(plan.cards.map((c) => c.item.id));
  const kept = results.filter((r) => inPlan.has(r.itemId));
  const byItem = new Map<string, CardResult[]>();
  for (const r of kept) byItem.set(r.itemId, [...(byItem.get(r.itemId) ?? []), r]);

  const items: Record<string, ItemState> = { ...base.items };
  for (const [id, list] of byItem) {
    if (isMadeItem(id)) continue;
    const before = base.items[id];
    const scored = list.filter((r) => counts(r.type));
    let after: ItemState | undefined = before;
    if (before === undefined) {
      if (list.some((r) => r.type === 'discover')) after = firstSeen(today);
    } else if (plan.scored && scored.length > 0) {
      // Une erreur ramène au niveau 1 ; un sans-faute ne fait monter que si l'élément était à revoir ce jour.
      if (!scored.every((r) => r.correct)) after = review(before, false, today);
      else if (isDue(before, today)) after = review(before, true, today);
    }
    if (after === undefined) continue;
    if (scored.length > 0) {
      let misses = after.misses;
      if (plan.scored) for (const r of scored) misses = r.correct ? Math.max(0, misses - 1) : misses + 1;
      after = { ...after, misses, last: scored[scored.length - 1].type };
    }
    items[id] = after;
  }

  const skills = { ...base.skills };
  for (const r of kept) {
    const skill = SKILL_OF[r.type];
    if (skill !== undefined) skills[skill] = recordSkill(skills[skill], r.correct);
  }
  // Le meilleur niveau jamais atteint, depuis la base : appliquer deux fois ne change rien.
  const bestSkills = { ...base.bestSkills };
  for (const skill of SKILLS) bestSkills[skill] = Math.max(base.bestSkills[skill], skillLevel(skills[skill]));

  const lessonsDone = [...base.lessonsDone];
  for (const lesson of allLessons()) {
    if (lessonsDone.includes(lesson.id)) continue;
    if (lesson.items.every((item) => items[item.id] !== undefined)) lessonsDone.push(lesson.id);
  }

  // Comme à la relecture d'une sauvegarde : la scène d'une leçon faite compte comme écoutée.
  const scenesHeard = [...base.scenesHeard];
  const heard = [
    ...kept.filter((r) => r.type === 'scene').map((r) => r.itemId),
    ...lessonsDone.flatMap((id) => sceneOf(id)?.id ?? []),
  ];
  for (const id of heard) if (!scenesHeard.includes(id)) scenesHeard.push(id);

  // Les phrases et répliques jouées, la plus récente à la fin.
  let recent = [...base.recent];
  for (const r of kept) {
    if (r.type !== 'hear' && r.type !== 'build' && r.type !== 'reply') continue;
    recent = [...recent.filter((id) => id !== r.itemId), r.itemId];
  }
  recent = recent.slice(-RECENT_MAX);

  const daysVisited = [...base.daysVisited];
  if (results.length > 0 && !daysVisited.includes(today)) daysVisited.push(today);

  return {
    ...base,
    items,
    lessonsDone,
    daysVisited,
    // La révision libre du programme fini tient lieu de séance du jour ; une leçon ou une séance en plus, non.
    lastDailyDone: finished && (plan.kind === 'daily' || plan.kind === 'review') ? today : base.lastDailyDone,
    settings: { ...base.settings },
    seenIntros: [...base.seenIntros],
    dialoguesDone: [...base.dialoguesDone],
    scenesHeard,
    skills,
    bestSkills,
    recent,
  };
}

import { allLessons } from '../../src/content';
import { addDays, type Day } from '../../src/core/dates';
import { emptyProgress, type Progress } from '../../src/core/progress';
import type { SessionPlan } from '../../src/core/session';
import type { ItemState } from '../../src/core/srs';

export const PLAN_DAY: Day = '2026-12-01';

const level = (i: number): ItemState['level'] => ((i % 5) + 1) as ItemState['level'];

/** Des progressions variées : vide, révisions de tous niveaux, leçon en cours, programme fini. */
export function planStates(): Record<string, Progress> {
  const lessons = allLessons();
  const program = lessons.flatMap((l) => l.items);

  const due12 = emptyProgress();
  program.slice(0, 12).forEach((item) => (due12.items[item.id] = { level: 1, due: addDays(PLAN_DAY, -1), known: false }));

  const absence = emptyProgress();
  absence.lessonsDone = lessons.map((l) => l.id);
  program.forEach((item, i) => {
    absence.items[item.id] = { level: level(i), due: addDays(PLAN_DAY, -60 + ((i * 7) % 23)), known: false };
  });

  const mixed = emptyProgress();
  program.slice(0, 40).forEach((item, i) => {
    mixed.items[item.id] = { level: level(i), due: addDays(PLAN_DAY, -(i % 3)), known: false };
  });
  mixed.lessonsDone = lessons.filter((l) => l.items.every((it) => mixed.items[it.id])).map((l) => l.id);

  const quiet = structuredClone(mixed);
  quiet.settings.speakCards = false;

  const finished = emptyProgress();
  finished.lessonsDone = lessons.map((l) => l.id);
  program.forEach((item, i) => {
    finished.items[item.id] = { level: level(i), due: addDays(PLAN_DAY, 1 + (i % 9)), known: false };
  });

  return { vide: emptyProgress(), 'douze dus': due12, absence, 'mélange': mixed, 'sans micro': quiet, fini: finished };
}

/** Une séance en texte, pour la comparer à une autre. */
export function planText(plan: SessionPlan): string[] {
  return [
    `${plan.kind} ${plan.scored} ${plan.lessonId}`,
    ...plan.cards.map((c) => `${c.type} ${c.item.id} ${c.choices.join('/')}`),
  ];
}

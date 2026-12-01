import { allLessons } from '../../src/content';
import { addDays, type Day } from '../../src/core/dates';
import { emptyProgress, type Progress } from '../../src/core/progress';
import type { ItemState } from '../../src/core/srs';
import { INTRO_TYPES } from '../../src/core/exercises';

export const PLAN_DAY: Day = '2026-12-01';

const level = (i: number): ItemState['level'] => ((i % 5) + 1) as ItemState['level'];

/** Des progressions variées : vide, révisions de tous niveaux, leçon en cours, programme fini. */
export function planStates(): Record<string, Progress> {
  const lessons = allLessons();
  const program = lessons.flatMap((l) => l.items);

  const due12 = emptyProgress();
  program.slice(0, 12).forEach((item) => (due12.items[item.id] = { level: 1, due: addDays(PLAN_DAY, -1), known: false, misses: 0, last: null }));

  const absence = emptyProgress();
  absence.lessonsDone = lessons.map((l) => l.id);
  program.forEach((item, i) => {
    absence.items[item.id] = { level: level(i), due: addDays(PLAN_DAY, -60 + ((i * 7) % 23)), known: false, misses: 0, last: null };
  });

  const mixed = emptyProgress();
  program.slice(0, 40).forEach((item, i) => {
    mixed.items[item.id] = { level: level(i), due: addDays(PLAN_DAY, -(i % 3)), known: false, misses: 0, last: null };
  });
  mixed.lessonsDone = lessons.filter((l) => l.items.every((it) => mixed.items[it.id])).map((l) => l.id);

  const quiet = structuredClone(mixed);
  quiet.settings.speakCards = false;

  // Tout le programme vu : tous les « Nouveau jeu » déjà présentés.
  absence.seenIntros = [...INTRO_TYPES];
  const finished = emptyProgress();
  finished.seenIntros = [...INTRO_TYPES];
  finished.lessonsDone = lessons.map((l) => l.id);
  program.forEach((item, i) => {
    finished.items[item.id] = { level: level(i), due: addDays(PLAN_DAY, 1 + (i % 9)), known: false, misses: 0, last: null };
  });

  return { vide: emptyProgress(), 'douze dus': due12, absence, 'mélange': mixed, 'sans micro': quiet, fini: finished };
}


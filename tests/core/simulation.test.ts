import { describe, expect, it } from 'vitest';
import { allLessons } from '../../src/content';
import { PATTERNS } from '../../src/content/patterns';
import { applySession } from '../../src/core/apply';
import { addDays, type Day } from '../../src/core/dates';
import { emptyProgress, type Progress } from '../../src/core/progress';
import { answer, currentCard, next, startRunner } from '../../src/core/runner';
import { DAILY_CAP, currentLesson, planDaily, type Card, type CardType, type SessionPlan } from '../../src/core/session';
import { seeded } from '../helpers/rng';

const START: Day = '2026-12-01';
const lessons = allLessons();
const GAMES: CardType[] = ['match', 'memory'];
const isGame = (c: Card): boolean => GAMES.includes(c.type);
/** Les sortes qui doivent apparaître dans les trois premières séances d'une élève qui commence. */
const BY_SESSION_3: CardType[] = [
  'discover',
  'scene',
  'recognize',
  'truefalse',
  'listen',
  'translate',
  'gap',
  'order',
  'hear',
  'build',
  'reply',
  'speak',
];
/** Et dans les six premières. */
const BY_SESSION_6: CardType[] = ['spell', 'match', 'memory'];

/** Une séance jouée : son plan, la progression d'avant, et si le programme était déjà fini. */
interface Played {
  day: Day;
  plan: SessionPlan;
  before: Progress;
  finished: boolean;
}

/**
 * Une élève qui répond juste 85 fois sur 100 (tirage à graine fixe), `perDay` séances du jour par jour pendant `days`
 * jours, avec la vraie composition, le vrai déroulé (cartes ratées remises) et le vrai report des résultats.
 */
function simulate(seed: number, days: number, perDay: number): { sessions: Played[]; progress: Progress } {
  const planRng = seeded(seed);
  const learner = seeded(seed * 7919 + 1);
  let p = emptyProgress();
  const sessions: Played[] = [];
  for (let d = 0; d < days; d++) {
    const day = addDays(START, d);
    for (let k = 0; k < perDay; k++) {
      const plan = planDaily(p, day, planRng);
      sessions.push({ day, plan, before: p, finished: currentLesson(p) === null });
      let s = startRunner(plan);
      for (let n = 0; n < 200 && !s.done; n++) {
        expect(currentCard(s)).not.toBeNull();
        s = next(answer(s, learner() < 0.85));
      }
      expect(s.done).toBe(true);
      p = applySession(p, plan, s.results, day, true);
    }
  }
  return { sessions, progress: p };
}

/** Les règles de chaque séance jouée. */
function checkSession({ plan, before, finished }: Played, label: string): void {
  const cards = plan.cards;
  const rest = cards.filter((c) => !isGame(c));
  // Un jeu à chaque séance, en dernier ; au plus DAILY_CAP cartes en plus.
  expect(isGame(cards.at(-1)!), label).toBe(true);
  expect(cards.filter(isGame), label).toHaveLength(1);
  expect(rest.length, label).toBeLessThanOrEqual(DAILY_CAP);
  // Une paire (élément, sorte) au plus une fois.
  expect(new Set(cards.map((c) => `${c.type}:${c.item.id}`)).size, label).toBe(cards.length);
  // Jamais deux cartes de même sorte à la suite, hors cartes découvrir groupées.
  for (let i = 1; i < cards.length; i++) {
    if (cards[i].type === 'discover') continue;
    expect(cards[i].type, `${label} : ${cards.map((c) => c.type).join(' ')}`).not.toBe(cards[i - 1].type);
  }
  const kinds = new Set(cards.map((c) => c.type)).size;
  if (cards.length >= 10) expect(kinds, label).toBeGreaterThanOrEqual(5);
  if (finished) expect(kinds, label).toBeGreaterThanOrEqual(4);
  // Aucune phrase modèle avant que tous ses mots (sa leçon et celles d'avant) soient vus.
  for (const c of cards.filter((x) => x.type === 'hear' || x.type === 'build')) {
    const pattern = PATTERNS.find((x) => x.id === c.item.id.split('#')[0])!;
    const upTo = lessons.slice(0, lessons.findIndex((l) => l.id === pattern.lessonId) + 1);
    for (const item of upTo.flatMap((l) => l.items)) expect(before.items[item.id], `${label} ${c.item.id}`).toBeDefined();
  }
}

/** Les sortes de cartes vues dans les `n` premières séances. */
const typesIn = (sessions: Played[], n: number): Set<CardType> =>
  new Set(sessions.slice(0, n).flatMap((s) => s.plan.cards.map((c) => c.type)));

/** Le rang de la séance (à partir de 1) où chaque leçon devient faite. */
function lessonDoneAt(sessions: Played[], progress: Progress): Map<string, number> {
  const at = new Map<string, number>();
  sessions.forEach((s, i) => {
    for (const id of s.before.lessonsDone) if (!at.has(id)) at.set(id, i);
  });
  for (const id of progress.lessonsDone) if (!at.has(id)) at.set(id, sessions.length);
  return at;
}

/** Les jours d'une élève à une séance par jour : assez pour finir le programme puis continuer après. */
const ONE_A_DAY = 75;

describe('simulation : une séance par jour', () => {
  for (const seed of [1, 2, 3]) {
    it(`graine ${seed} : variété dès le début, bornes, toutes les leçons faites, puis séances encore variées`, () => {
      const { sessions, progress } = simulate(seed, ONE_A_DAY, 1);
      sessions.forEach((s, i) => checkSession(s, `graine ${seed}, séance ${i + 1}`));

      const first3 = typesIn(sessions, 3);
      for (const t of BY_SESSION_3) expect(first3, t).toContain(t);
      const first6 = typesIn(sessions, 6);
      for (const t of BY_SESSION_6) expect(first6, t).toContain(t);

      // Deux séances par leçon : la moitié du programme faite en 30 jours, tout fait avant la fin.
      const at = lessonDoneAt(sessions, progress);
      expect(sessions[30].before.lessonsDone.length).toBeGreaterThanOrEqual(15);
      expect(progress.lessonsDone.length).toBe(lessons.length);
      for (const l of lessons) expect(at.get(l.id), l.id).toBeLessThanOrEqual(2 * (lessons.indexOf(l) + 1));
      // Le programme fini, des séances encore jouées.
      expect(sessions.filter((s) => s.finished).length).toBeGreaterThanOrEqual(10);
    });
  }
});

describe('simulation : trois séances par jour pendant une semaine', () => {
  it('les mêmes règles, et le programme avance d’une leçon toutes les deux séances', () => {
    const { sessions, progress } = simulate(4, 7, 3);
    expect(sessions).toHaveLength(21);
    sessions.forEach((s, i) => checkSession(s, `séance ${i + 1}`));
    for (const t of BY_SESSION_3) expect(typesIn(sessions, 3), t).toContain(t);
    for (const t of BY_SESSION_6) expect(typesIn(sessions, 6), t).toContain(t);
    expect(progress.lessonsDone.length).toBeGreaterThanOrEqual(10);
  });
});

/** Le tableau des premières séances et les chiffres de la simulation : `SIMULATION=1 npx vitest run simulation`. */
describe.runIf(process.env.SIMULATION)('simulation : tableau pour relire', () => {
  it('les six premières séances et les chiffres', () => {
    const { sessions, progress } = simulate(1, ONE_A_DAY, 1);
    const lines = sessions.slice(0, 6).map((s, i) => `séance ${i + 1} (${s.plan.cards.length}) : ${s.plan.cards.map((c) => c.type).join(' ')}`);
    const sizes = sessions.map((s) => s.plan.cards.length).sort((a, b) => a - b);
    const learning = sessions.filter((s) => !s.finished).map((s) => s.plan.cards.length).sort((a, b) => a - b);
    const done = sessions.filter((s) => s.finished).map((s) => s.plan.cards.length).sort((a, b) => a - b);
    const freq = new Map<CardType, number>();
    for (const s of sessions.slice(0, 30)) for (const c of s.plan.cards) freq.set(c.type, (freq.get(c.type) ?? 0) + 1);
    const at = lessonDoneAt(sessions, progress);
    const median = (xs: number[]): number => xs[Math.floor(xs.length / 2)];
    console.log(
      [
        ...lines,
        `cartes par séance (jeu compris) : min ${sizes[0]}, médiane ${median(sizes)}, max ${sizes.at(-1)}`,
        `pendant le programme : min ${learning[0]}, médiane ${median(learning)}, max ${learning.at(-1)}`,
        `après le programme : min ${done[0]}, médiane ${median(done)}, max ${done.at(-1)} (${done.length} séances)`,
        `sortes sur les 30 premières séances : ${[...freq].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', ')}`,
        `leçons faites après 30 jours : ${sessions[30].before.lessonsDone.length}`,
        `séance où chaque leçon est faite : ${lessons.map((l) => at.get(l.id)).join(' ')}`,
      ].join('\n'),
    );
  });
});

import { describe, expect, it } from 'vitest';
import {
  CARD_TYPES,
  CATCH_UP,
  CHOICE_RUN_MAX,
  CHOICE_SHARE_FROM,
  CHOICE_SHARE_HARD,
  CHOICE_SHARE_MAX,
  DAILY_CAP,
  DIFFICULT_SLOWDOWN,
  DISCOVER_RUN,
  GESTURE_OF,
  INTRO_MAX,
  MAX_SPEAK,
  NEW_MAX,
  PRACTICE_MAX,
  SHORT_SPELL,
  WARMUP_FIRST,
  currentLesson,
  dailyQuota,
  dueItems,
  newToday,
  planDaily,
  planDifficult,
  planLesson,
  previewDaily,
  withoutListen,
  type Card,
  type CardType,
  type SessionPlan,
} from '../../src/core/session';
import { pickChoices } from '../../src/core/choices';
import { allLessons } from '../../src/content';
import { PATTERNS } from '../../src/content/patterns';
import { DIALOGUES, sceneOf } from '../../src/content/dialogues';
import type { Item } from '../../src/content/types';
import { addDays, type Day } from '../../src/core/dates';
import { emptyProgress, type Progress } from '../../src/core/progress';
import { isDue, type ItemState } from '../../src/core/srs';
import { INTRO_TYPES, canSpell, gameGroup, spellCard, spellTarget, trueFalseCard } from '../../src/core/exercises';
import { isDifficult } from '../../src/core/skills';
import { seeded } from '../helpers/rng';
import { PLAN_DAY, planStates } from '../helpers/plan-states';

const today: Day = '2026-12-01';
const lessons = allLessons();
const programItems: Item[] = lessons.flatMap((l) => l.items);
const inProgram = (id: string): boolean => programItems.some((i) => i.id === id);

const GAMES: CardType[] = ['match', 'memory'];
const GUIDED: CardType[] = ['recognize', 'truefalse', 'listen', 'gap'];
const FIRST: CardType[] = ['recognize', 'truefalse', 'listen'];
const PRODUCTION: CardType[] = ['translate', 'spell', 'order'];
const isGame = (c: Card): boolean => GAMES.includes(c.type);
const isChoice = (c: Card): boolean => GESTURE_OF[c.type] === 'choisir';
const count = (cards: Card[], type: CardType): number => cards.filter((c) => c.type === type).length;
const ids = (cards: Card[]): string[] => cards.map((c) => c.item.id);
const key = (c: Card): string => `${c.type}:${c.item.id}`;
const types = (cards: Card[]): Set<CardType> => new Set(cards.map((c) => c.type));
/** Les exercices : tout sauf découvrir, la scène et le jeu final ; le jeu du milieu compte (geste « jouer »). */
const exercises = (cards: Card[]): Card[] =>
  cards.filter((c, i) => GESTURE_OF[c.type] !== 'suivre' && !(i === cards.length - 1 && isGame(c)));
/** Les exercices sans aucun jeu. */
const drills = (cards: Card[]): Card[] => cards.filter((c) => !['discover', 'scene'].includes(c.type) && !isGame(c));

function state(level: ItemState['level'], due: Day, misses = 0, last: CardType | null = null): ItemState {
  return { level, due, known: false, misses, last };
}

/** Tout le programme appris, leçons finies, scènes écoutées, à échéance dans le futur. */
function finishedProgress(): Progress {
  const p = emptyProgress();
  programItems.forEach((item, i) => {
    p.items[item.id] = state(2, addDays(today, 1 + (i % 9)));
  });
  p.lessonsDone = lessons.map((l) => l.id);
  p.scenesHeard = DIALOGUES.map((d) => d.id);
  p.seenIntros = [...INTRO_TYPES];
  return p;
}

/** Les `n` premières leçons vues en entier, faites, leurs scènes écoutées, pas encore à revoir, tout présenté. */
function lessonsLearned(n: number): Progress {
  const p = emptyProgress();
  p.seenIntros = [...INTRO_TYPES];
  for (const l of lessons.slice(0, n)) {
    for (const item of l.items) p.items[item.id] = state(2, addDays(today, 3));
    p.lessonsDone.push(l.id);
    p.scenesHeard.push(sceneOf(l.id)!.id);
  }
  return p;
}

/** Une progression tirée au hasard : des leçons vues, une leçon à moitié, des niveaux, échéances et erreurs variés. */
function randomState(seed: number): Progress {
  const rng = seeded(seed);
  const p = emptyProgress();
  const done = Math.floor(rng() * (lessons.length + 1));
  for (const l of lessons.slice(0, done)) {
    for (const item of l.items) {
      p.items[item.id] = state(
        (1 + Math.floor(rng() * 5)) as ItemState['level'],
        addDays(today, Math.floor(rng() * 21) - 10),
        rng() < 0.2 ? 2 + Math.floor(rng() * 3) : Math.floor(rng() * 2),
        rng() < 0.5 ? null : CARD_TYPES[Math.floor(rng() * CARD_TYPES.length)],
      );
    }
    p.lessonsDone.push(l.id);
    p.scenesHeard.push(sceneOf(l.id)!.id);
  }
  const next = lessons[done];
  if (next && rng() < 0.5) {
    const k = Math.floor(rng() * next.items.length);
    for (const item of next.items.slice(0, k)) p.items[item.id] = state(1, addDays(today, Math.floor(rng() * 3) - 1));
    if (k > 0 && rng() < 0.7) p.scenesHeard.push(sceneOf(next.id)!.id);
  }
  p.settings.speakCards = rng() < 0.6;
  p.daysVisited = rng() < 0.5 ? [] : [addDays(today, -1)];
  // Des leçons faites : la plupart des « Nouveau jeu » déjà vus, pas tous.
  if (done > 0) p.seenIntros = INTRO_TYPES.filter(() => rng() < 0.75);
  return p;
}

const RANDOM_STATES = Array.from({ length: 40 }, (_, i) => randomState(100 + i));

function allStates(): [string, Progress][] {
  return [...Object.entries(planStates()), ...RANDOM_STATES.map((p, i): [string, Progress] => [`hasard ${i}`, p])];
}

/**
 * Les règles de forme de tout plan : une paire (élément, sorte) au plus une fois ; au plus deux jeux, jamais sur les
 * mêmes mots ; un jeu qui n'est pas en dernier est un jeu de paires du milieu, loin de la fin ; jamais deux voisines de
 * même sorte (hors découvertes, au plus DISCOVER_RUN à la suite) ; jamais plus de 3 cartes « choisir » à la suite ;
 * une nouveauté découverte avant tout exercice sur elle.
 */
function checkShape(plan: SessionPlan, label: string): void {
  const cards = plan.cards;
  const seq = `${label} : ${cards.map((c) => c.type).join(' ')}`;
  expect(new Set(cards.map(key)).size, seq).toBe(cards.length);
  const games = cards.filter(isGame);
  expect(games.length, seq).toBeLessThanOrEqual(2);
  for (const g of games.filter((x) => x !== cards.at(-1))) {
    expect(g.type, seq).toBe('memory');
    expect(cards.indexOf(g), seq).toBeLessThan(cards.length - 1);
  }
  if (games.length === 2) {
    const words = games.map((g) => g.group!.map((i) => i.id).sort().join(','));
    expect(words[0], seq).not.toBe(words[1]);
  }
  let choiceRun = 0;
  let discoverRun = 0;
  cards.forEach((c, i) => {
    choiceRun = isChoice(c) ? choiceRun + 1 : 0;
    discoverRun = c.type === 'discover' ? discoverRun + 1 : 0;
    expect(choiceRun, seq).toBeLessThanOrEqual(CHOICE_RUN_MAX);
    expect(discoverRun, seq).toBeLessThanOrEqual(DISCOVER_RUN);
    if (i > 0 && c.type !== 'discover') expect(c.type, seq).not.toBe(cards[i - 1].type);
  });
  for (const d of cards.filter((c) => c.type === 'discover')) {
    const at = cards.indexOf(d);
    cards.forEach((c, i) => {
      const on = c.item.id === d.item.id || (c.group ?? []).some((w) => w.id === d.item.id);
      if (on && c !== d) expect(i, `${seq} ${d.item.id}`).toBeGreaterThan(at);
    });
  }
}

/** Les types « Nouveau jeu » pas encore présentés qu'un plan ferait découvrir. */
const newIntros = (plan: SessionPlan, p: Progress): Set<CardType> =>
  new Set(plan.cards.map((c) => c.type).filter((t) => INTRO_TYPES.includes(t) && !p.seenIntros.includes(t)));

/**
 * La part du geste « choisir » : au plus CHOICE_SHARE_MAX des exercices d'une séance d'au moins CHOICE_SHARE_FROM
 * exercices, CHOICE_SHARE_HARD quand plus de la moitié de ses éléments résistent. Sans échappatoire.
 */
function checkShare(plan: SessionPlan, p: Progress, label: string): void {
  const ex = exercises(plan.cards);
  if (ex.length < CHOICE_SHARE_FROM) return;
  const items = [...new Set(plan.cards.filter((c) => inProgram(c.item.id) && !isGame(c)).map((c) => c.item.id))];
  const hard = items.filter((id) => p.items[id] !== undefined && isDifficult(p.items[id]));
  const limit = hard.length * 2 > items.length ? CHOICE_SHARE_HARD : CHOICE_SHARE_MAX;
  expect(ex.filter(isChoice).length, `${label} : ${ex.map((c) => c.type).join(' ')}`).toBeLessThanOrEqual(limit * ex.length + 1e-9);
}

describe('constantes', () => {
  it('bornes, gestes, rattrapage', () => {
    expect([NEW_MAX, DAILY_CAP, MAX_SPEAK, WARMUP_FIRST, PRACTICE_MAX, SHORT_SPELL]).toEqual([4, 20, 2, 3, 2, 6]);
    const byGesture = (g: string): CardType[] => CARD_TYPES.filter((t) => GESTURE_OF[t] === g).sort();
    expect(byGesture('choisir')).toEqual(['gap', 'hear', 'listen', 'recognize', 'reply', 'translate', 'truefalse']);
    expect(byGesture('assembler')).toEqual(['build', 'order', 'spell']);
    expect(byGesture('dire')).toEqual(['speak']);
    expect(byGesture('jouer')).toEqual(['match', 'memory']);
    expect(byGesture('suivre')).toEqual(['discover', 'scene']);
    expect([CHOICE_RUN_MAX, CHOICE_SHARE_MAX, CHOICE_SHARE_HARD, CHOICE_SHARE_FROM]).toEqual([3, 0.55, 0.65, 10]);
    expect(CATCH_UP).toEqual([
      { maxDue: 12, reviews: 6, fresh: 4, every: 1 },
      { maxDue: 30, reviews: 8, fresh: 4, every: 1 },
      { maxDue: 45, reviews: 12, fresh: 2, every: 1 },
      { maxDue: Infinity, reviews: 14, fresh: 1, every: 3 },
    ]);
    expect(DIFFICULT_SLOWDOWN).toBe(12);
  });
});

describe('leçon en cours et éléments à revoir', () => {
  it('la leçon en cours', () => {
    expect(currentLesson(emptyProgress())?.id).toBe(lessons[0].id);
    const p = emptyProgress();
    p.lessonsDone = [lessons[0].id];
    expect(currentLesson(p)?.id).toBe(lessons[1].id);
    expect(currentLesson(finishedProgress())).toBeNull();
  });

  it("échéance la plus ancienne d'abord, puis ordre du programme", () => {
    const p = emptyProgress();
    const [a, b, c, d] = programItems;
    p.items[d.id] = state(1, addDays(today, -3));
    p.items[c.id] = state(1, addDays(today, -1));
    p.items[b.id] = state(1, addDays(today, -3));
    p.items[a.id] = state(1, addDays(today, 2));
    p.items['inconnu'] = state(1, addDays(today, -5));
    expect(dueItems(p, today).map((i) => i.id)).toEqual([b.id, d.id, c.id]);
  });
});

describe('rattrapage', () => {
  /** n éléments dus aujourd'hui, en suivant le programme, les leçons toutes vues marquées faites. */
  function dueN(n: number, misses = 0): Progress {
    const p = emptyProgress();
    programItems.slice(0, n).forEach((item) => (p.items[item.id] = state(1, addDays(today, -1), misses)));
    p.lessonsDone = lessons.filter((l) => l.items.every((it) => p.items[it.id])).map((l) => l.id);
    p.scenesHeard = p.lessonsDone.map((id) => sceneOf(id)!.id);
    return p;
  }

  it('révisions et nouveautés selon les mots dus', () => {
    for (const [n, reviews, fresh] of [
      [0, 6, 4],
      [12, 6, 4],
      [13, 8, 4],
      [30, 8, 4],
      [31, 12, 2],
      [45, 12, 2],
    ]) {
      expect(dailyQuota(dueN(n), today), `${n} dus`).toEqual({ reviews, fresh });
    }
  });

  it('plus de 45 mots dus : 14 révisions, et une nouveauté un jour sur trois (jamais aucune pour toujours)', () => {
    const visited = (k: number): Day[] => Array.from({ length: k }, (_, i) => addDays(today, -1 - i));
    for (const n of [46, 60, 120]) {
      const fresh: number[] = [];
      for (let k = 0; k < 9; k++) {
        const quota = dailyQuota({ ...dueN(n), daysVisited: visited(k) }, today);
        expect(quota.reviews, `${n} dus`).toBe(14);
        fresh.push(quota.fresh);
      }
      // Le rang du jour : 1 à 9 ; une nouveauté les jours 3, 6 et 9.
      expect(fresh, `${n} dus`).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    }
  });

  it('12 mots qui résistent ou plus : au plus 2 nouveautés', () => {
    expect(dailyQuota(dueN(11, 2), today).fresh).toBe(4);
    expect(dailyQuota(dueN(12, 2), today).fresh).toBe(2);
  });

  it('la séance suit : révisions, nouveautés', () => {
    for (const n of [5, 20, 45, 80]) {
      const p = dueN(n);
      const quota = dailyQuota(p, today);
      for (const seed of [1, 2, 3]) {
        const plan = planDaily(p, today, seeded(seed));
        const due = new Set(drills(plan.cards).filter((c) => p.items[c.item.id] && c.type !== 'speak').map((c) => c.item.id));
        // Le rattrapage, moins les révisions qui ne peuvent être que « choisir » quand la variété le demande
        // (elles restent dues), jamais sous 4.
        expect(due.size, `${n} dus`).toBeLessThanOrEqual(Math.min(quota.reviews, n));
        expect(due.size, `${n} dus`).toBeGreaterThanOrEqual(Math.min(4, n));
        expect(count(plan.cards, 'discover'), `${n} dus`).toBeLessThanOrEqual(quota.fresh);
        if (quota.fresh === 0) {
          expect(count(plan.cards, 'discover')).toBe(0);
          expect(count(plan.cards, 'scene')).toBe(0);
        }
        checkShape(plan, `${n} dus`);
      }
    }
  });
});

describe('séance du jour : première séance', () => {
  const lesson = lessons[0];
  const fresh = lesson.items.slice(0, NEW_MAX);

  it('la scène d’abord, puis les découvertes, chacune suivie de son premier exercice guidé, ni traduire ni épeler', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const plan = planDaily(emptyProgress(), today, seeded(seed));
      expect(plan.kind).toBe('daily');
      expect(plan.scored).toBe(true);
      expect(plan.lessonId).toBe(lesson.id);
      expect(plan.cards[0].type).toBe('scene');
      expect(plan.cards[0].dialogueId).toBe(sceneOf(lesson.id)!.id);
      expect(plan.cards[1].type).toBe('discover');
      expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(fresh.map((i) => i.id));
      for (const item of fresh) {
        const at = plan.cards.findIndex((c) => c.type === 'discover' && c.item.id === item.id);
        const ex = drills(plan.cards).filter((c) => c.item.id === item.id && c.type !== 'speak' && !isGame(c));
        expect(ex.length, item.id).toBeGreaterThanOrEqual(1);
        expect(FIRST, item.id).toContain(ex[0].type);
        expect(plan.cards.indexOf(ex[0])).toBeGreaterThan(at);
        for (const c of ex) expect(c.type, item.id).not.toBe('translate');
        // Épeler le jour de la découverte : un mot court, en second exercice seulement.
        for (const c of ex.filter((x) => x.type === 'spell')) {
          expect(spellTarget(item).length, item.id).toBeLessThanOrEqual(SHORT_SPELL);
          expect(ex.indexOf(c), item.id).toBeGreaterThan(0);
        }
      }
      checkShape(plan, `graine ${seed}`);
      for (const t of ['hear', 'build', 'reply'] as const) expect(count(plan.cards, t)).toBe(0);
      // Plusieurs gestes : au moins une carte « assembler » (épeler Hello), les deux cartes dire, le jeu de paires au
      // milieu sur les mots du jour, et au plus 55 % de « choisir » même dans cette petite séance.
      const ex = exercises(plan.cards);
      expect(ex.some((c) => GESTURE_OF[c.type] === 'assembler')).toBe(true);
      expect(count(plan.cards, 'speak')).toBe(MAX_SPEAK);
      const mid = plan.cards.find((c, i) => c.type === 'memory' && i < plan.cards.length - 1)!;
      expect(mid).toBeDefined();
      expect(new Set(mid.group!.map((i) => i.id))).toEqual(new Set(fresh.map((i) => i.id)));
      expect(plan.cards.indexOf(mid)).toBeGreaterThan(plan.cards.map((c) => c.type).lastIndexOf('discover'));
      expect(ex.filter(isChoice).length).toBeLessThanOrEqual(CHOICE_SHARE_MAX * ex.length);
      // Seulement 4 mots connus : pas de second jeu sur les mêmes mots. Le jeu du milieu est le jeu du jour, la
      // séance finit sur un exercice.
      expect(plan.cards.filter(isGame)).toEqual([mid]);
      expect(isGame(plan.cards.at(-1)!)).toBe(false);
      expect(previewDaily(emptyProgress(), today).game).toBe(true);
    }
  });

  it('les nouveautés deux par deux : deux découvertes, leurs premiers exercices, puis les deux suivantes', () => {
    const orders = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const plan = planDaily(emptyProgress(), today, seeded(seed));
      const at = (type: CardType, id: string): number => plan.cards.findIndex((c) => c.type === type && c.item.id === id);
      const firstOf = (id: string): number => plan.cards.findIndex((c) => c.item.id === id && c.type !== 'discover' && !isGame(c));
      const [a, b, c, d] = fresh.map((i) => i.id);
      expect(at('discover', b), `graine ${seed}`).toBe(at('discover', a) + 1);
      // Les premiers exercices de la première paire avant la découverte de la troisième nouveauté.
      expect(firstOf(a), `graine ${seed}`).toBeLessThan(at('discover', c));
      expect(firstOf(b), `graine ${seed}`).toBeLessThan(at('discover', c));
      expect(at('discover', d), `graine ${seed}`).toBe(at('discover', c) + 1);
      orders.add(firstOf(a) < firstOf(b) ? 'dans l’ordre' : 'à rebours');
      checkShape(plan, `graine ${seed}`);
    }
    // Pas toujours dans l'ordre des découvertes.
    expect(orders.size).toBe(2);
  });

  it('au plus deux « Nouveau jeu » : les paires cachées et épeler (geste d’assembler) passent devant vrai ou faux', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const plan = planDaily(emptyProgress(), today, seeded(seed));
      expect([...newIntros(plan, emptyProgress())].sort(), `graine ${seed}`).toEqual(['memory', 'spell']);
    }
    // Vrai ou faux déjà présenté : il revient, épeler et les paires aussi.
    const seen = { ...emptyProgress(), seenIntros: ['truefalse'] };
    const types = new Set<CardType>();
    for (const seed of [1, 2, 3, 4, 5, 6]) for (const c of planDaily(seen, today, seeded(seed)).cards) types.add(c.type);
    expect(types).toContain('truefalse');
  });

  it('sans micro, chaque mot court découvert est épelé : deux cartes « assembler » quand la leçon a deux mots courts', () => {
    // Leçon 2 : Please et Sorry sont courts.
    const p = lessonsLearned(1);
    p.settings.speakCards = false;
    p.seenIntros = [...INTRO_TYPES];
    for (const seed of [1, 2, 3]) {
      const plan = planDaily(p, today, seeded(seed));
      const fresh = plan.cards.filter((c) => c.type === 'discover').map((c) => c.item);
      const short = fresh.filter((i) => canSpell(i) && spellTarget(i).length <= SHORT_SPELL);
      expect(short.length).toBeGreaterThanOrEqual(2);
      for (const i of short) expect(plan.cards.some((c) => c.type === 'spell' && c.item.id === i.id), `${seed} ${i.id}`).toBe(true);
      checkShape(plan, `graine ${seed}`);
    }
  });

  it('sans micro ou sans voix, la première séance garde au plus 55 % de « choisir »', () => {
    const quiet = emptyProgress();
    quiet.settings.speakCards = false;
    for (const seed of [1, 2, 3]) {
      for (const plan of [planDaily(quiet, today, seeded(seed)), withoutListen(planDaily(emptyProgress(), today, seeded(seed)), seeded(seed))]) {
        const ex = exercises(plan.cards);
        expect(ex.filter(isChoice).length, ex.map((c) => c.type).join(' ')).toBeLessThanOrEqual(CHOICE_SHARE_MAX * ex.length);
        expect(count(plan.cards, 'discover')).toBe(NEW_MAX);
        checkShape(plan, `graine ${seed}`);
      }
    }
  });

  it('sans le micro non plus : formes tenues, toutes les découvertes', () => {
    const p = emptyProgress();
    p.settings.speakCards = false;
    for (const seed of [1, 2, 3]) {
      const plan = planDaily(p, today, seeded(seed));
      expect(count(plan.cards, 'speak')).toBe(0);
      checkShape(plan, `graine ${seed}`);
      expect(count(plan.cards, 'discover')).toBe(NEW_MAX);
    }
  });

  it('les cartes dire réparties : jamais les deux collées à la fin', () => {
    for (const [name, p] of allStates()) {
      const plan = planDaily(p, PLAN_DAY, seeded(2));
      const ex = drills(plan.cards);
      const at = ex.map((c, i) => (c.type === 'speak' ? i : -1)).filter((i) => i >= 0);
      if (at.length === 2) {
        expect(at[1] - at[0], name).toBeGreaterThanOrEqual(2);
        expect(at[0], name).toBeLessThan(ex.length - 2);
      }
    }
  });

  it('même séance à graine égale', () => {
    expect(planDaily(emptyProgress(), today, seeded(9))).toEqual(planDaily(emptyProgress(), today, seeded(9)));
  });
});

describe('séance du jour : la scène et la leçon dès la quatrième carte', () => {
  it('pas de scène quand elle est déjà écoutée', () => {
    const p = emptyProgress();
    p.scenesHeard = [sceneOf(lessons[0].id)!.id];
    expect(count(planDaily(p, today, seeded(1)).cards, 'scene')).toBe(0);
  });

  it('leçon commencée avant la mise à jour, scène pas écoutée : proposée, juste avant les découvertes', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items.slice(0, 3)) p.items[item.id] = state(1, addDays(today, 2));
    const plan = planDaily(p, today, seeded(1));
    const at = plan.cards.findIndex((c) => c.type === 'scene');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(plan.cards[at + 1].type).toBe('discover');
  });

  it('au plus 3 cartes avant la scène ou la première nouveauté, les autres révisions mêlées à la suite', () => {
    for (const [name, p] of allStates()) {
      for (const seed of [1, 2]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed));
        const start = plan.cards.findIndex((c) => c.type === 'scene' || c.type === 'discover');
        if (start >= 0) expect(start, name).toBeLessThanOrEqual(WARMUP_FIRST);
      }
    }
  });
});

describe('séance du jour : au milieu d’une leçon', () => {
  const lesson = lessons[0];
  const half = 4;

  function midLesson(dueToday: boolean): Progress {
    const p = emptyProgress();
    for (const item of lesson.items.slice(0, half)) p.items[item.id] = state(1, dueToday ? today : addDays(today, 1));
    p.scenesHeard = [sceneOf(lesson.id)!.id];
    p.daysVisited = [addDays(today, -1)];
    return p;
  }

  it('les nouveautés reprennent au premier élément non vu ; les vus reviennent', () => {
    const plan = planDaily(midLesson(true), today, seeded(1));
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(lesson.items.slice(half, half + NEW_MAX).map((i) => i.id));
    for (const item of lesson.items.slice(0, half)) expect(ids(drills(plan.cards))).toContain(item.id);
    checkShape(plan, 'milieu');
  });

  it('les éléments vus pas encore dus reçoivent un second exercice quand il y a la place', () => {
    const plan = planDaily(midLesson(false), today, seeded(1));
    const seen = lesson.items.slice(0, half).filter((item) => drills(plan.cards).some((c) => c.item.id === item.id && c.type !== 'speak' && !isGame(c)));
    expect(seen.length).toBeGreaterThan(0);
  });
});

describe('séance du jour : comprendre, fabriquer, répondre', () => {
  const sentenceOf = (c: Card): string => c.item.id;
  const patternOf = (c: Card): string => c.item.id.split('#')[0];

  it('leçon 1 finie : un seul modèle, une carte comprendre et une fabriquer sur deux phrases différentes', () => {
    const p = lessonsLearned(1);
    for (const seed of [1, 2, 3, 4, 5]) {
      const plan = planDaily(p, today, seeded(seed));
      const hear = plan.cards.filter((c) => c.type === 'hear');
      const build = plan.cards.filter((c) => c.type === 'build');
      expect(hear).toHaveLength(1);
      expect(build).toHaveLength(1);
      expect(sentenceOf(hear[0])).not.toBe(sentenceOf(build[0]));
      const reply = plan.cards.filter((c) => c.type === 'reply');
      expect(reply.length).toBeGreaterThanOrEqual(1);
      for (const c of reply) expect(c.dialogueId).toBe(sceneOf(lessons[0].id)!.id);
      checkShape(plan, `graine ${seed}`);
    }
  });

  it('plusieurs leçons apprises : 2 comprendre, 2 fabriquer, 2 répondre, toutes des phrases différentes', () => {
    const p = lessonsLearned(4);
    for (const seed of [1, 2, 3, 4]) {
      const plan = planDaily(p, today, seeded(seed));
      for (const t of ['hear', 'build', 'reply'] as const) expect(count(plan.cards, t), t).toBe(PRACTICE_MAX);
      const sentences = plan.cards.filter((c) => c.type === 'hear' || c.type === 'build').map(sentenceOf);
      expect(new Set(sentences).size).toBe(sentences.length);
      const hearPatterns = plan.cards.filter((c) => c.type === 'hear').map(patternOf);
      expect(new Set(hearPatterns).size).toBe(2);
      expect(new Set(plan.cards.filter((c) => c.type === 'reply').map((c) => c.item.id)).size).toBe(2);
      checkShape(plan, `graine ${seed}`);
    }
  });

  it('une leçon plus loin vue en entier, une leçon d’avant pas finie : pas de phrase modèle de cette leçon', () => {
    const p = lessonsLearned(1);
    for (const item of lessons[2].items) p.items[item.id] = state(2, addDays(today, 3));
    for (const seed of [1, 2, 3]) {
      const plan = planDaily(p, today, seeded(seed));
      for (const c of plan.cards.filter((x) => x.type === 'hear' || x.type === 'build')) expect(patternOf(c).startsWith(lessons[0].id)).toBe(true);
    }
  });

  it('les phrases et répliques jouées récemment sont évitées tant qu’une autre est possible', () => {
    const p = lessonsLearned(6);
    const first = planDaily(p, today, seeded(1));
    const played = first.cards.filter((c) => ['hear', 'build', 'reply'].includes(c.type)).map((c) => c.item.id);
    const again = planDaily({ ...p, recent: played }, today, seeded(1));
    for (const c of again.cards.filter((x) => ['hear', 'build', 'reply'].includes(x.type))) {
      expect(played, c.item.id).not.toContain(c.item.id);
    }
  });

  it('aucune phrase modèle d’une leçon pas encore toute vue ; répondre sur une scène écoutée d’une leçon faite', () => {
    for (const [name, p] of allStates()) {
      for (const seed of [1, 2]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed));
        for (const c of plan.cards.filter((x) => x.type === 'hear' || x.type === 'build')) {
          const pattern = PATTERNS.find((x) => x.id === patternOf(c))!;
          // Sa leçon et toutes celles d'avant vues en entier.
          const rank = lessons.findIndex((l) => l.id === pattern.lessonId);
          for (const l of lessons.slice(0, rank + 1)) {
            expect(l.items.every((i) => p.items[i.id] !== undefined), `${name} ${c.item.id} ${l.id}`).toBe(true);
          }
        }
        for (const c of plan.cards.filter((x) => x.type === 'reply')) {
          const scene = DIALOGUES.find((d) => d.id === c.dialogueId)!;
          expect(p.scenesHeard, name).toContain(scene.id);
          expect(p.lessonsDone, name).toContain(scene.afterLesson);
        }
      }
    }
  });
});

describe('séance du jour : un élément découvert plus tôt le même jour', () => {
  it('newToday : niveau 1 et échéance demain (découvert ou raté aujourd’hui)', () => {
    expect(newToday(state(1, addDays(today, 1)), today)).toBe(true);
    expect(newToday(state(1, today), today)).toBe(false);
    expect(newToday(state(2, addDays(today, 1)), today)).toBe(false);
    expect(newToday(state(1, addDays(today, 2)), today)).toBe(false);
  });

  it('deuxième séance du jour : ni traduire, ni épeler un mot long, pour les mots découverts le matin', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const first = planDaily(emptyProgress(), today, seeded(seed));
      const p = emptyProgress();
      p.daysVisited = [today];
      for (const c of first.cards.filter((x) => x.type === 'discover')) p.items[c.item.id] = state(1, addDays(today, 1), 0, 'recognize');
      const second = planDaily(p, today, seeded(seed + 10));
      for (const c of drills(second.cards).filter((x) => p.items[x.item.id] !== undefined)) {
        expect(c.type, `${seed} ${c.item.id}`).not.toBe('translate');
        if (c.type === 'spell') expect(spellTarget(c.item).length).toBeLessThanOrEqual(SHORT_SPELL);
      }
    }
  });
});

describe('séance du jour : choix de l’exercice', () => {
  it('le dernier exercice d’un élément n’est pas redonné', () => {
    for (const item of programItems.slice(0, 40)) {
      for (const last of ['recognize', 'truefalse', 'listen', 'translate', 'spell', 'order'] as const) {
        for (const seed of [1, 2]) {
          const p = finishedProgress();
          p.items[item.id] = state(2, today, 0, last);
          const card = planDaily(p, today, seeded(seed)).cards.find((c) => c.item.id === item.id && c.type !== 'speak' && !isGame(c))!;
          expect(card.type, `${item.id} ${last}`).not.toBe(last);
        }
      }
    }
  });

  it('un mot qui résiste : un exercice guidé, au moins deux sortes possibles même sans son dernier', () => {
    for (const item of programItems.filter((i) => i.kind === 'word').slice(0, 20)) {
      const seen = new Set<CardType>();
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const p = finishedProgress();
        p.items[item.id] = state(4, today, 3, 'recognize');
        const card = planDaily(p, today, seeded(seed)).cards.find((c) => c.item.id === item.id && c.type !== 'speak' && !isGame(c))!;
        expect(GUIDED, item.id).toContain(card.type);
        expect(card.type).not.toBe('recognize');
        seen.add(card.type);
      }
      expect(seen.size, item.id).toBe(2);
    }
  });

  it('les mots qui résistent passent en premier', () => {
    const p = finishedProgress();
    programItems.slice(0, 20).forEach((item, i) => (p.items[item.id] = state(1, addDays(today, -1 - i), i >= 12 ? 3 : 0)));
    const plan = planDaily(p, today, seeded(1));
    const reviewed = new Set(drills(plan.cards).filter((c) => c.type !== 'speak' && inProgram(c.item.id)).map((c) => c.item.id));
    for (const item of programItems.slice(12, 20)) expect(reviewed.has(item.id), item.id).toBe(true);
  });

  it('un élément de niveau 3 ou plus reçoit un exercice de production', () => {
    for (const item of programItems) {
      for (const level of [3, 4, 5] as const) {
        const p = finishedProgress();
        p.items[item.id] = state(level, today);
        const card = planDaily(p, today, seeded(level)).cards.find((c) => c.item.id === item.id && c.type !== 'speak' && !isGame(c))!;
        expect(PRODUCTION, `${item.id} ${level}`).toContain(card.type);
        if (card.type === 'spell') expect(canSpell(item)).toBe(true);
      }
    }
  });
});

describe('séance du jour : bornes et variété sur des progressions variées', () => {
  it('au plus 20 cartes hors jeu, 4 découvertes ; formes, part de « choisir », 5 sortes dès 10 cartes, 3 gestes dès 8 exercices', () => {
    for (const [name, p] of allStates()) {
      for (const seed of [1, 2, 3]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed));
        checkShape(plan, name);
        checkShare(plan, p, name);
        const rest = plan.cards.filter((c) => !isGame(c));
        expect(rest.length, name).toBeLessThanOrEqual(DAILY_CAP);
        expect(count(rest, 'discover'), name).toBeLessThanOrEqual(NEW_MAX);
        expect(count(rest, 'speak'), name).toBeLessThanOrEqual(p.settings.speakCards ? MAX_SPEAK : 0);
        for (const t of ['hear', 'build', 'reply'] as const) expect(count(rest, t), name).toBeLessThanOrEqual(PRACTICE_MAX);
        if (plan.cards.length >= 10) expect(types(plan.cards).size, name).toBeGreaterThanOrEqual(5);
        const ex = exercises(plan.cards);
        if (ex.length >= 8) expect(new Set(ex.map((c) => GESTURE_OF[c.type])).size, name).toBeGreaterThanOrEqual(3);
        for (const c of plan.cards) {
          if (!['scene', 'hear', 'build', 'reply'].includes(c.type)) expect(inProgram(c.item.id), name).toBe(true);
        }
      }
    }
  });

  it('au plus deux « Nouveau jeu » par séance, avec et sans voix, sur toutes les progressions', () => {
    for (const [name, p] of allStates()) {
      for (const seed of [1, 2]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed));
        expect(newIntros(plan, p).size, name).toBeLessThanOrEqual(INTRO_MAX);
        expect(newIntros(withoutListen(plan, seeded(seed)), p).size, `${name} sans voix`).toBeLessThanOrEqual(INTRO_MAX);
        const lesson = currentLesson(p);
        if (lesson) expect(newIntros(planLesson(p, lesson.id, seeded(seed), PLAN_DAY), p).size, `${name} leçon`).toBeLessThanOrEqual(INTRO_MAX);
      }
    }
    expect(INTRO_MAX).toBe(2);
  });

  it('une leçon finie, comprendre, fabriquer, répondre et relier pas encore présentés : relier d’abord, puis un geste d’assembler', () => {
    const p = lessonsLearned(1);
    p.seenIntros = ['truefalse', 'gap', 'spell', 'memory', 'dialogue'];
    for (const seed of [1, 2, 3]) {
      const plan = planDaily(p, today, seeded(seed));
      const fresh = newIntros(plan, p);
      expect(fresh.size, `graine ${seed}`).toBeLessThanOrEqual(INTRO_MAX);
      if (plan.cards.some((c) => c.type === 'match')) expect(fresh, `graine ${seed}`).toContain('match');
      expect(fresh, `graine ${seed}`).toContain('build');
      checkShape(plan, `graine ${seed}`);
      checkShare(plan, p, `graine ${seed}`);
    }
    // Tout présenté : comprendre, fabriquer et répondre reviennent.
    const all = { ...p, seenIntros: [...INTRO_TYPES] };
    const plan = planDaily(all, today, seeded(1));
    for (const t of ['hear', 'build', 'reply'] as const) expect(count(plan.cards, t), t).toBeGreaterThanOrEqual(1);
  });

  it("60 jours d'absence avec tout à échéance : 14 révisions, aucune nouveauté le premier jour", () => {
    const start: Day = '2026-09-01';
    const p = finishedProgress();
    programItems.forEach((item, i) => (p.items[item.id] = state(((i % 5) + 1) as ItemState['level'], addDays(start, (i * 7) % 23))));
    const back = addDays(start, 60);
    const plan = planDaily(p, back, seeded(1));
    expect(plan.kind).toBe('daily');
    const reviewed = new Set(drills(plan.cards).filter((c) => c.type !== 'speak' && inProgram(c.item.id)).map((c) => c.item.id));
    expect(reviewed.size).toBe(14);
    expect(count(plan.cards, 'discover')).toBe(0);
    checkShape(plan, 'absence');
  });

  it('progression réparée, toutes les leçons marquées faites mais rien d’appris : nouveautés de la première leçon', () => {
    const p = emptyProgress();
    p.lessonsDone = lessons.map((l) => l.id);
    const plan = planDaily(p, today, seeded(1));
    expect(plan.kind).toBe('daily');
    expect(plan.lessonId).toBe(lessons[0].id);
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(lessons[0].items.slice(0, NEW_MAX).map((i) => i.id));
  });

  it('jamais 0 carte tant qu’il reste du contenu non vu', () => {
    for (let k = 0; k < lessons.length; k++) {
      const p = emptyProgress();
      for (const l of lessons.slice(0, k)) for (const item of l.items) p.items[item.id] = state(1, addDays(today, 2));
      expect(planDaily(p, today, seeded(1)).cards.length).toBeGreaterThan(0);
    }
  });
});

describe('séance du jour : programme fini', () => {
  it('rien à échéance : révision libre non notée de 6 éléments, comprendre, fabriquer, répondre, jeu', () => {
    const p = finishedProgress();
    const selections = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5]) {
      const plan = planDaily(p, today, seeded(seed));
      expect(plan.kind).toBe('review');
      expect(plan.scored).toBe(false);
      const learned = drills(plan.cards).filter((c) => inProgram(c.item.id) && c.type !== 'speak');
      expect(new Set(ids(learned)).size).toBe(6);
      selections.add([...new Set(ids(learned))].sort().join(','));
      for (const t of ['hear', 'build', 'reply'] as const) expect(count(plan.cards, t)).toBe(PRACTICE_MAX);
      expect(isGame(plan.cards.at(-1)!)).toBe(true);
      expect(types(plan.cards).size).toBeGreaterThanOrEqual(5);
      checkShape(plan, `graine ${seed}`);
      checkShare(plan, p, `graine ${seed}`);
    }
    expect(selections.size).toBeGreaterThan(1);
  });

  it('des éléments à échéance : séance du jour notée', () => {
    const p = finishedProgress();
    p.items[programItems[3].id] = state(4, today);
    const plan = planDaily(p, today, seeded(1));
    expect(plan.kind).toBe('daily');
    expect(plan.scored).toBe(true);
    expect(types(plan.cards).size).toBeGreaterThanOrEqual(4);
  });
});

describe('le jeu du jour', () => {
  it('un jeu dans chaque séance dès 4 mots ; un jeu final seulement sur d’autres mots que le jeu du milieu', () => {
    for (const [name, p] of [...Object.entries(planStates()), ...allStates()]) {
      for (const seed of [1, 2]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed));
        const games = plan.cards.filter(isGame);
        const discovered = plan.cards.filter((c) => c.type === 'discover').map((c) => c.item);
        const known = [...programItems.filter((i) => p.items[i.id] !== undefined), ...discovered];
        const words = gameGroup([known], seeded(1));
        if (words.length >= 4) expect(games.length, name).toBeGreaterThanOrEqual(1);
        const mid = games.find((g) => g !== plan.cards.at(-1));
        if (mid === undefined) continue;
        // Les mots hors du jeu du milieu : 4 font des paires cachées, 5 relier ; sinon pas de jeu final.
        const used = new Set(mid.group!.map((i) => i.id));
        const others = gameGroup([known.filter((i) => !used.has(i.id))], seeded(1)).length;
        const end = isGame(plan.cards.at(-1)!) ? plan.cards.at(-1)! : null;
        expect(end !== null, `${name} : ${others} autres mots`).toBe(others >= 4);
        if (end) for (const w of end.group!) expect(used.has(w.id), `${name} ${w.id}`).toBe(false);
      }
    }
  });

  it('deuxième séance d’une élève neuve : paires au milieu, pas de second jeu sur les mêmes mots, annonce « un jeu »', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items.slice(0, NEW_MAX)) p.items[item.id] = state(1, today);
    p.scenesHeard = [sceneOf(lessons[0].id)!.id];
    p.daysVisited = [addDays(today, -1)];
    for (const seed of [1, 2, 3]) {
      const plan = planDaily(p, today, seeded(seed));
      const games = plan.cards.filter(isGame);
      expect(games.map((g) => g.type), `graine ${seed}`).toEqual(['memory']);
      expect(isGame(plan.cards.at(-1)!)).toBe(false);
      checkShape(plan, `graine ${seed}`);
    }
    expect(previewDaily(p, today).game).toBe(true);
  });

  it('des paires cachées au milieu, sur les mots du jour ; à la fin, relier dès 5 mots', () => {
    const p = lessonsLearned(3);
    for (const seed of [1, 2, 3, 4]) {
      const plan = planDaily(p, today, seeded(seed));
      const games = plan.cards.filter(isGame);
      expect(games.map((c) => c.type)).toEqual(['memory', 'match']);
      const at = plan.cards.indexOf(games[0]);
      expect(at).toBeGreaterThanOrEqual(Math.floor((plan.cards.length - 1) / 3));
      expect(at).toBeLessThan(plan.cards.length - 2);
      // Les mots découverts aujourd'hui d'abord.
      const fresh = plan.cards.filter((c) => c.type === 'discover' && c.item.kind === 'word').map((c) => c.item.id);
      for (const id of fresh.slice(0, 4)) expect(games[0].group!.map((i) => i.id)).toContain(id);
      expect(games[0].group).toHaveLength(4);
      expect(games[1].group).toHaveLength(5);
      // Relier ne reprend aucun mot des paires.
      for (const w of games[1].group!) expect(games[0].group!.map((i) => i.id)).not.toContain(w.id);
    }
  });

  it('une séance où la plupart des mots résistent : les paires sur ces mots, des cartes « assembler », au plus 65 % de « choisir »', () => {
    const p = lessonsLearned(4);
    const learned = lessons.slice(0, 4).flatMap((l) => l.items);
    learned.forEach((item, i) => (p.items[item.id] = state(1, addDays(today, -1), 3, i % 2 === 0 ? 'recognize' : 'truefalse')));
    for (const seed of [1, 2, 3]) {
      const plan = planDaily(p, today, seeded(seed));
      const mid = plan.cards.find((c, i) => c.type === 'memory' && i < plan.cards.length - 1)!;
      expect(mid).toBeDefined();
      for (const w of mid.group!) expect(isDifficult(p.items[w.id]), w.id).toBe(true);
      const ex = exercises(plan.cards);
      expect(ex.filter((c) => GESTURE_OF[c.type] === 'assembler').length).toBeGreaterThanOrEqual(2);
      expect(ex.filter(isChoice).length, ex.map((c) => c.type).join(' ')).toBeLessThanOrEqual(CHOICE_SHARE_HARD * ex.length);
      // Épeler seulement un mot court ; remettre dans l'ordre une phrase.
      for (const c of ex.filter((x) => x.type === 'spell')) expect(spellTarget(c.item).length).toBeLessThanOrEqual(SHORT_SPELL);
      checkShape(plan, `graine ${seed}`);
    }
  });
});

describe('refaire ou faire une leçon', () => {
  it('la leçon en cours sur une progression vide : scène, toutes les nouveautés, exercices variés, jeu', () => {
    const lesson = lessons[0];
    for (const seed of [1, 2, 3]) {
      const plan = planLesson(emptyProgress(), lesson.id, seeded(seed));
      expect(plan.kind).toBe('lesson');
      expect(plan.scored).toBe(true);
      expect(plan.cards[0].type).toBe('scene');
      expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(lesson.items.map((i) => i.id));
      checkShape(plan, 'leçon');
      checkShare(plan, emptyProgress(), 'leçon');
      // Un jeu de paires au milieu ; la leçon 1 n'a qu'un mot de plus : pas de second jeu.
      expect(plan.cards.filter(isGame).map((c) => c.type)).toEqual(['memory']);
      expect(isGame(plan.cards.at(-1)!)).toBe(false);
      for (const c of plan.cards) {
        expect(c.type).not.toBe('translate');
        if (c.type === 'spell') expect(spellTarget(c.item).length).toBeLessThanOrEqual(SHORT_SPELL);
      }
    }
  });

  it('une leçon plus loin, les leçons d’avant faites : comprendre, fabriquer et répondre en plus', () => {
    const p = lessonsLearned(3);
    const plan = planLesson(p, lessons[3].id, seeded(1), today);
    for (const t of ['hear', 'build', 'reply'] as const) expect(count(plan.cards, t), t).toBeGreaterThanOrEqual(1);
    checkShape(plan, 'leçon 4');
  });

  it('une leçon déjà faite : non notée, sans la scène', () => {
    const plan = planLesson(lessonsLearned(1), lessons[0].id, seeded(1));
    expect(plan.scored).toBe(false);
    expect(count(plan.cards, 'scene')).toBe(0);
    checkShape(plan, 'refaite');
  });

  it('erreurs : leçon plus loin, leçon inconnue', () => {
    expect(() => planLesson(emptyProgress(), lessons[2].id, seeded(1))).toThrow(Error);
    expect(() => planLesson(emptyProgress(), 'inconnue', seeded(1))).toThrow(Error);
  });
});

describe('revoir les mots qui résistent', () => {
  it('aucun mot qui résiste : séance en plus vide', () => {
    expect(planDifficult(lessonsLearned(3), seeded(1))).toEqual({ kind: 'extra', scored: true, lessonId: null, cards: [] });
  });

  /** Une carte d'un autre geste que « choisir » pour l'élément : épeler, remettre dans l'ordre, ou un jeu de paires. */
  const otherGesture = (plan: SessionPlan, id: string): boolean =>
    plan.cards.some((c) => (c.item.id === id && !isChoice(c) && !isGame(c)) || (isGame(c) && c.group!.some((w) => w.id === id)));

  /** Les règles de la séance « Les revoir maintenant ». */
  function checkDifficult(plan: SessionPlan, p: Progress, label: string): void {
    checkShape(plan, label);
    const items = [...new Set(plan.cards.filter((c) => !isGame(c)).map((c) => c.item.id))];
    expect(items.length, label).toBeLessThanOrEqual(10);
    for (const id of items) {
      const own = plan.cards.filter((c) => c.item.id === id && !isGame(c));
      // Une carte guidée d'abord, jamais son dernier exercice.
      expect(GUIDED, `${label} ${id}`).toContain(own[0].type);
      for (const c of own) expect(c.type, `${label} ${id}`).not.toBe(p.items[id].last);
      // Au plus une carte guidée, et la seconde (s'il y en a une) d'un autre geste.
      expect(own.filter(isChoice).length, `${label} ${id}`).toBe(1);
    }
    // Les jeux : des paires cachées sur ces mots, une par 4 mots, au plus 2, jamais en dernier.
    const games = plan.cards.filter(isGame);
    expect(games.length, label).toBeLessThanOrEqual(2);
    for (const g of games) {
      expect(g.type, label).toBe('memory');
      expect(g, label).not.toBe(plan.cards.at(-1));
      for (const w of g.group!) expect(items, label).toContain(w.id);
    }
    expect(plan.cards.filter((c) => !isGame(c)).length, label).toBeLessThanOrEqual(DAILY_CAP);
  }

  it('au plus 10, ceux qui ont le plus résisté ; un guidé puis un autre geste chacun ; séance en plus, notée', () => {
    const p = lessonsLearned(6);
    const learned = lessons.slice(0, 6).flatMap((l) => l.items);
    learned.slice(0, 14).forEach((item, i) => (p.items[item.id] = state(1, addDays(today, 1), 2 + (i % 5), null)));
    const expected = learned
      .slice(0, 14)
      .map((item, i) => ({ id: item.id, misses: 2 + (i % 5), order: i }))
      .sort((a, b) => b.misses - a.misses || a.order - b.order)
      .slice(0, 10)
      .map((x) => x.id);
    for (const seed of [1, 2, 3]) {
      const plan = planDifficult(p, seeded(seed));
      expect(plan.kind).toBe('extra');
      expect(plan.scored).toBe(true);
      expect(new Set(plan.cards.filter((c) => !isGame(c)).map((c) => c.item.id))).toEqual(new Set(expected));
      checkDifficult(plan, p, `graine ${seed}`);
      // Un autre geste pour chaque élément qui en a un : épeler un mot court, remettre une phrase dans l'ordre, ou
      // les paires cachées pour un mot.
      for (const id of expected) {
        const item = programItems.find((i) => i.id === id)!;
        const hasOther = item.kind === 'phrase' || (canSpell(item) && spellTarget(item).length <= SHORT_SPELL);
        if (hasOther) expect(otherGesture(plan, id), `graine ${seed} ${id}`).toBe(true);
      }
      // Les mots pris dans un jeu : au moins un jeu dès 4 mots qui y tiennent.
      const words = gameGroup([expected.map((id) => programItems.find((i) => i.id === id)!)], seeded(1));
      if (words.length >= 4) expect(plan.cards.some(isGame), `graine ${seed}`).toBe(true);
    }
  });

  it('dix mots longs, sans épeler possible : des paires cachées pour eux, jamais plus de 3 « choisir » à la suite', () => {
    const p = lessonsLearned(lessons.length);
    const long = programItems.filter((i) => i.kind === 'word' && !(canSpell(i) && spellTarget(i).length <= SHORT_SPELL)).slice(0, 10);
    const lasts: CardType[] = ['recognize', 'truefalse', 'listen'];
    long.forEach((item, i) => (p.items[item.id] = state(1, addDays(today, 1), 3, lasts[i % 3])));
    for (const seed of [1, 2, 3]) {
      for (const plan of [planDifficult(p, seeded(seed)), withoutListen(planDifficult(p, seeded(seed)), seeded(seed))]) {
        checkDifficult(plan, p, `graine ${seed}`);
        const items = new Set(plan.cards.filter((c) => !isGame(c)).map((c) => c.item.id));
        // Chaque mot gardé a sa carte ; il en reste assez (deux jeux de 4 mots séparent 9 « choisir » au plus).
        expect(items.size, `graine ${seed}`).toBeGreaterThanOrEqual(8);
        expect(plan.cards.filter(isGame)).toHaveLength(2);
      }
    }
  });

  it('au plus deux « Nouveau jeu » dans cette séance aussi', () => {
    const p = lessonsLearned(6);
    p.seenIntros = [];
    lessons.slice(0, 6).flatMap((l) => l.items).slice(0, 12).forEach((item) => (p.items[item.id] = state(1, addDays(today, 1), 3, null)));
    for (const seed of [1, 2, 3]) expect(newIntros(planDifficult(p, seeded(seed)), p).size).toBeLessThanOrEqual(INTRO_MAX);
  });
});

describe('annonce de la séance du jour', () => {
  function checkAgreement(p: Progress, day: Day, seed: number, label: string): void {
    const plan = planDaily(p, day, seeded(seed));
    const preview = previewDaily(p, day);
    expect(preview.kind, label).toBe(plan.kind);
    expect(preview.fresh, label).toBe(count(plan.cards, 'discover'));
    expect(preview.scene, label).toBe(plan.cards.some((c) => c.type === 'scene'));
    expect(preview.game, label).toBe(plan.cards.some(isGame));
    const reviewed = drills(plan.cards).filter(
      (c) => c.type !== 'speak' && p.items[c.item.id] !== undefined && (plan.kind === 'review' || isDue(p.items[c.item.id], day)),
    );
    expect(preview.review, label).toBe(new Set(ids(reviewed)).size);
  }

  it('annonce ce que le plan compose, sur toutes les progressions et plusieurs graines', () => {
    for (const [name, p] of allStates()) for (const seed of [1, 5, 9]) checkAgreement(p, PLAN_DAY, seed, name);
    checkAgreement(finishedProgress(), today, 3, 'fini');
  });

  it('sans voix anglaise : annonce la séance sans voix, sur toutes les progressions', () => {
    for (const [name, p] of allStates()) {
      for (const seed of [1, 5]) {
        const plan = withoutListen(planDaily(p, PLAN_DAY, seeded(seed)), seeded(seed));
        const preview = previewDaily(p, PLAN_DAY, false);
        expect(preview.fresh, name).toBe(count(plan.cards, 'discover'));
        expect(preview.scene, name).toBe(plan.cards.some((c) => c.type === 'scene'));
        expect(preview.game, name).toBe(plan.cards.some(isGame));
        const reviewed = drills(plan.cards).filter(
          (c) => c.type !== 'speak' && p.items[c.item.id] !== undefined && (plan.kind === 'review' || isDue(p.items[c.item.id], PLAN_DAY)),
        );
        expect(preview.review, name).toBe(new Set(ids(reviewed)).size);
      }
    }
  });

  it('leçon à moitié vue : rang, éléments vus et taille', () => {
    const half = Math.floor(lessons[1].items.length / 2);
    const p = lessonsLearned(1);
    lessons[1].items.slice(0, half).forEach((item) => (p.items[item.id] = state(2, addDays(today, 5))));
    const preview = previewDaily(p, today);
    expect(preview.lesson?.id).toBe(lessons[1].id);
    expect([preview.lessonIndex, preview.lessonCount, preview.lessonSeen, preview.lessonSize]).toEqual([
      2,
      lessons.length,
      half,
      lessons[1].items.length,
    ]);
  });

  it('programme fini : pas de leçon, rang 0', () => {
    const preview = previewDaily(finishedProgress(), today);
    expect(preview.lesson).toBeNull();
    expect(preview.lessonIndex).toBe(0);
  });
});

describe('sans voix anglaise', () => {
  it('plus aucune carte écouter, épeler ni comprendre ; scène et répondre restent ; mêmes règles de forme', () => {
    for (const [name, p] of allStates()) {
      const plan = planDaily(p, PLAN_DAY, seeded(3));
      const out = withoutListen(plan, seeded(1));
      for (const t of ['listen', 'hear', 'spell'] as const) expect(count(out.cards, t), name).toBe(0);
      // La version sans voix est composée à part, avec les mêmes règles ; la séance garde sa sorte et sa leçon.
      expect(out.voiceless).toBeUndefined();
      expect({ ...out, cards: [] }).toEqual({ kind: plan.kind, scored: plan.scored, lessonId: plan.lessonId, cards: [] });
      expect(count(out.cards, 'scene'), name).toBe(count(plan.cards, 'scene'));
      checkShape(out, name);
      checkShare(out, p, name);
      // Le dernier exercice d'un élément n'est jamais redonné.
      for (const c of drills(out.cards)) {
        const s = p.items[c.item.id];
        if (c.type !== 'speak' && s?.last) expect(c.type, `${name} ${c.item.id}`).not.toBe(s.last);
      }
    }
  });

  it('un mot dont le dernier exercice est reconnaître reçoit, sans voix, une autre sorte écrite', () => {
    const item = programItems[0];
    const q = finishedProgress();
    q.items[item.id] = state(2, today, 0, 'recognize');
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const out = withoutListen(planDaily(q, today, seeded(seed)), seeded(1));
      const own = out.cards.find((c) => c.item.id === item.id && c.type !== 'speak' && !isGame(c))!;
      expect(['truefalse', 'translate']).toContain(own.type);
    }
  });
  it('une carte écouter dont l’élément a déjà une carte reconnaître est retirée (plan sans versions écrites)', () => {
    const item = programItems[0];
    const rng = seeded(2);
    const plan: SessionPlan = {
      kind: 'daily',
      scored: true,
      lessonId: null,
      cards: [
        { type: 'recognize', item, choices: pickChoices(item, 'fr', rng) },
        { type: 'order', item: programItems.find((i) => i.kind === 'phrase')!, choices: [] },
        { type: 'listen', item, choices: pickChoices(item, 'fr', rng) },
      ],
    };
    expect(withoutListen(plan, seeded(1)).cards.map(key)).toEqual([`recognize:${item.id}`, `order:${plan.cards[1].item.id}`]);
  });

  it('épeler devient traduire, ou disparaît si l’élément l’a déjà ; vrai ou faux reste', () => {
    const [a, b] = programItems.filter(canSpell);
    const rng = seeded(4);
    const translateB: Card = { type: 'translate', item: b, choices: pickChoices(b, 'en', rng) };
    const tf = trueFalseCard(a, rng);
    const phrase = programItems.find((i) => i.kind === 'phrase')!;
    const order: Card = { type: 'order', item: phrase, choices: [] };
    const plan: SessionPlan = { kind: 'daily', scored: true, lessonId: null, cards: [spellCard(a, rng), translateB, order, tf, spellCard(b, rng)] };
    const out = withoutListen(plan, seeded(2));
    expect(new Set(out.cards.map(key))).toEqual(
      new Set([`translate:${a.id}`, `translate:${b.id}`, `truefalse:${a.id}`, `order:${phrase.id}`]),
    );
    checkShape(out, 'épeler');
  });

  it('sans carte à remplacer, la séance ne change pas', () => {
    const [a, b, c] = programItems;
    const rng = seeded(5);
    const plan: SessionPlan = {
      kind: 'daily',
      scored: true,
      lessonId: null,
      cards: [{ type: 'recognize', item: a, choices: pickChoices(a, 'fr', rng) }, trueFalseCard(b, rng), { type: 'translate', item: c, choices: pickChoices(c, 'en', rng) }],
    };
    expect(withoutListen(plan, seeded(1))).toEqual(plan);
  });
});

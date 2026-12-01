import { describe, expect, it } from 'vitest';
import {
  CARD_TYPES,
  DAILY_CAP,
  MAX_SPEAK,
  NEW_MAX,
  WARMUP_MAX,
  currentLesson,
  dueItems,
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
import { isDifficult } from '../../src/core/skills';
import { seeded } from '../helpers/rng';
import { PLAN_DAY, planStates } from '../helpers/plan-states';
import { canSpell, spellCard, trueFalseCard } from '../../src/core/exercises';

const today: Day = '2026-12-01';
const lessons = allLessons();
const programItems: Item[] = lessons.flatMap((l) => l.items);
const inProgram = (id: string): boolean => programItems.some((i) => i.id === id);

const GAMES: CardType[] = ['match', 'memory'];
const GUIDED: CardType[] = ['recognize', 'truefalse'];
const FIRST: CardType[] = ['recognize', 'truefalse', 'listen'];
const PRODUCTION: CardType[] = ['translate', 'spell', 'order'];
const isGame = (c: Card): boolean => GAMES.includes(c.type);
const count = (cards: Card[], type: CardType): number => cards.filter((c) => c.type === type).length;
const ids = (cards: Card[]): string[] => cards.map((c) => c.item.id);
const key = (c: Card): string => `${c.type}:${c.item.id}`;
const types = (cards: Card[]): Set<CardType> => new Set(cards.map((c) => c.type));

function state(level: ItemState['level'], due: Day, misses = 0, last: CardType | null = null): ItemState {
  return { level, due, known: false, misses, last };
}

/** Tout le programme appris, leçons finies, à échéance dans le futur. */
function finishedProgress(): Progress {
  const p = emptyProgress();
  programItems.forEach((item, i) => {
    p.items[item.id] = state(2, addDays(today, 1 + (i % 9)));
  });
  p.lessonsDone = lessons.map((l) => l.id);
  p.scenesHeard = DIALOGUES.map((d) => d.id);
  return p;
}

/** Les `n` premières leçons vues en entier, faites, leurs scènes écoutées, pas encore à revoir. */
function lessonsLearned(n: number): Progress {
  const p = emptyProgress();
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
  return p;
}

const RANDOM_STATES = Array.from({ length: 40 }, (_, i) => randomState(100 + i));

/** Les états de test : ceux de plan-states, puis des progressions au hasard. */
function allStates(): [string, Progress][] {
  return [
    ...Object.entries(planStates()),
    ...RANDOM_STATES.map((p, i): [string, Progress] => [`hasard ${i}`, p]),
  ];
}

/** Vérifie les règles communes à tout plan : identité, jeu en dernier, jamais deux sortes de suite. */
function checkShape(plan: SessionPlan, label: string): void {
  const cards = plan.cards;
  expect(new Set(cards.map(key)).size, label).toBe(cards.length);
  const games = cards.filter(isGame);
  expect(games.length, label).toBeLessThanOrEqual(1);
  if (games.length === 1) expect(cards.at(-1), label).toBe(games[0]);
  for (let i = 1; i < cards.length; i++) {
    if (cards[i].type === 'discover') continue;
    expect(cards[i].type, `${label} : ${cards.map((c) => c.type).join(' ')}`).not.toBe(cards[i - 1].type);
  }
}

/**
 * Comme checkShape, quand deux voisines de même sorte ne peuvent pas toujours être évitées (sans voix, épeler devient
 * traduire) : entre deux cartes fixes (découvrir, scène, jeu), pas plus de répétitions que le minimum possible avec
 * ces cartes, une sorte présente k fois parmi n ne pouvant pas éviter 2k - n - 1 répétitions.
 */
function checkFewestRepeats(plan: SessionPlan, label: string): void {
  const cards = plan.cards;
  expect(new Set(cards.map(key)).size, label).toBe(cards.length);
  const games = cards.filter(isGame);
  if (games.length === 1) expect(cards.at(-1), label).toBe(games[0]);
  const fixed: CardType[] = ['discover', 'scene', ...GAMES];
  let segment: Card[] = [];
  const check = (): void => {
    const counts = [...types(segment)].map((t) => count(segment, t));
    const least = Math.max(0, 2 * Math.max(0, ...counts) - segment.length - 1);
    let repeats = 0;
    for (let i = 1; i < segment.length; i++) if (segment[i].type === segment[i - 1].type) repeats++;
    expect(repeats, `${label} : ${segment.map((c) => c.type).join(' ')}`).toBeLessThanOrEqual(least);
    segment = [];
  };
  for (const c of cards) {
    if (fixed.includes(c.type)) check();
    else segment.push(c);
  }
  check();
}

/** Au plus NEW_MAX découvertes à la suite, et chacune suivie d'un exercice de son élément. */
function checkDiscoverGroups(cards: Card[], label: string): void {
  let run = 0;
  cards.forEach((c, i) => {
    run = c.type === 'discover' ? run + 1 : 0;
    expect(run, label).toBeLessThanOrEqual(NEW_MAX);
    if (c.type !== 'discover') return;
    const later = cards.slice(i + 1).some((o) => o.item.id === c.item.id && !['discover', 'speak'].includes(o.type) && !isGame(o));
    expect(later, `${label} : ${c.item.id}`).toBe(true);
  });
}

describe('constantes', () => {
  it('échauffement, nouveautés, borne de la séance, cartes dire', () => {
    expect([WARMUP_MAX, NEW_MAX, DAILY_CAP, MAX_SPEAK]).toEqual([6, 4, 24, 2]);
  });
});

describe('leçon en cours', () => {
  it('la première leçon sur une progression vide', () => {
    expect(currentLesson(emptyProgress())?.id).toBe(lessons[0].id);
  });

  it('la première leçon absente des leçons faites', () => {
    const p = emptyProgress();
    p.lessonsDone = [lessons[0].id];
    expect(currentLesson(p)?.id).toBe(lessons[1].id);
  });

  it('rien quand tout est fini', () => {
    expect(currentLesson(finishedProgress())).toBeNull();
  });

  it('saute une leçon non marquée faite dont tout est déjà vu', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items) p.items[item.id] = state(1, addDays(today, 2));
    expect(currentLesson(p)?.id).toBe(lessons[1].id);
  });

  it('rien quand tout est vu, même sans leçon marquée faite', () => {
    const p = finishedProgress();
    p.lessonsDone = [];
    expect(currentLesson(p)).toBeNull();
  });
});

describe('éléments à revoir', () => {
  it("échéance la plus ancienne d'abord, puis ordre du programme", () => {
    const p = emptyProgress();
    const [a, b, c, d] = programItems;
    p.items[d.id] = state(1, addDays(today, -3));
    p.items[c.id] = state(1, addDays(today, -1));
    p.items[b.id] = state(1, addDays(today, -3));
    p.items[a.id] = state(1, addDays(today, 2));
    expect(dueItems(p, today).map((i) => i.id)).toEqual([b.id, d.id, c.id]);
  });

  it("compte l'échéance du jour même et ignore un identifiant inconnu", () => {
    const p = emptyProgress();
    p.items[programItems[0].id] = state(1, today);
    p.items['inconnu'] = state(1, addDays(today, -5));
    expect(dueItems(p, today).map((i) => i.id)).toEqual([programItems[0].id]);
  });
});

describe('séance du jour : première séance', () => {
  const lesson = lessons[0];
  const fresh = lesson.items.slice(0, NEW_MAX);

  it('la scène d’abord, puis 4 découvertes groupées, puis un premier exercice guidé pour chacune', () => {
    const plan = planDaily(emptyProgress(), today, seeded(1));
    expect(plan.kind).toBe('daily');
    expect(plan.scored).toBe(true);
    expect(plan.lessonId).toBe(lesson.id);
    const [scene, ...rest] = plan.cards;
    expect(scene.type).toBe('scene');
    expect(scene.dialogueId).toBe(sceneOf(lesson.id)!.id);
    expect(rest.slice(0, NEW_MAX).map((c) => c.type)).toEqual(Array(NEW_MAX).fill('discover'));
    expect(ids(rest.slice(0, NEW_MAX))).toEqual(fresh.map((i) => i.id));
    for (const item of fresh) {
      const ex = plan.cards.filter((c) => c.item.id === item.id && !['discover', 'speak'].includes(c.type) && !isGame(c));
      expect(ex.length, item.id).toBeGreaterThanOrEqual(1);
      expect(FIRST, item.id).toContain(ex[0].type);
      for (const c of ex.slice(1)) expect(c.type, item.id).not.toBe('spell');
    }
  });

  it('variée dès le premier jour : au moins 5 sortes, un jeu en dernier, jamais deux fois de suite', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const plan = planDaily(emptyProgress(), today, seeded(seed));
      checkShape(plan, `graine ${seed}`);
      checkDiscoverGroups(plan.cards, `graine ${seed}`);
      expect(types(plan.cards).size).toBeGreaterThanOrEqual(5);
      expect(isGame(plan.cards.at(-1)!)).toBe(true);
      // Rien d'appris : ni comprendre, ni fabriquer, ni répondre.
      for (const t of ['hear', 'build', 'reply'] as const) expect(count(plan.cards, t)).toBe(0);
    }
  });

  it('au plus 2 cartes dire, aucune sans le micro', () => {
    expect(count(planDaily(emptyProgress(), today, seeded(1)).cards, 'speak')).toBe(MAX_SPEAK);
    const p = emptyProgress();
    p.settings.speakCards = false;
    expect(count(planDaily(p, today, seeded(1)).cards, 'speak')).toBe(0);
  });

  it('les choix : 3 traductions pour reconnaître et écouter, 3 anglais pour traduire', () => {
    const plan = planDaily(emptyProgress(), today, seeded(1));
    for (const card of plan.cards) {
      if (card.type === 'recognize' || card.type === 'listen') {
        expect(card.choices).toHaveLength(3);
        expect(card.choices).toContain(card.item.fr);
      } else if (card.type === 'translate') {
        expect(card.choices).toHaveLength(3);
        expect(card.choices).toContain(card.item.en);
      } else if (card.type === 'discover' || card.type === 'speak' || card.type === 'scene') {
        expect(card.choices).toEqual([]);
      }
    }
  });

  it('même séance à graine égale', () => {
    expect(planDaily(emptyProgress(), today, seeded(9))).toEqual(planDaily(emptyProgress(), today, seeded(9)));
  });
});

describe('séance du jour : la scène', () => {
  it('pas de scène quand elle est déjà écoutée', () => {
    const p = emptyProgress();
    p.scenesHeard = [sceneOf(lessons[0].id)!.id];
    expect(count(planDaily(p, today, seeded(1)).cards, 'scene')).toBe(0);
  });

  it('leçon commencée avant la mise à jour, scène pas écoutée : proposée une fois, avant les découvertes', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items.slice(0, 3)) p.items[item.id] = state(1, addDays(today, 2));
    const plan = planDaily(p, today, seeded(1));
    const at = plan.cards.findIndex((c) => c.type === 'scene');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(plan.cards[at + 1].type).toBe('discover');
  });

  it('pas de scène quand la leçon en cours n’a plus rien à découvrir (programme fini)', () => {
    const p = finishedProgress();
    p.scenesHeard = [];
    expect(count(planDaily(p, today, seeded(1)).cards, 'scene')).toBe(0);
  });
});

describe('séance du jour : au milieu d’une leçon', () => {
  const lesson = lessons[0];
  const half = 4;

  /** La moitié de la leçon vue hier, à revoir aujourd'hui ; la scène écoutée. */
  function midLesson(dueToday: boolean): Progress {
    const p = emptyProgress();
    for (const item of lesson.items.slice(0, half)) p.items[item.id] = state(1, dueToday ? today : addDays(today, 1));
    p.scenesHeard = [sceneOf(lesson.id)!.id];
    p.daysVisited = [addDays(today, -1)];
    return p;
  }

  it('les nouveautés reprennent au premier élément non vu ; les vus reviennent en échauffement', () => {
    const p = midLesson(true);
    const plan = planDaily(p, today, seeded(1));
    const expected = lesson.items.slice(half, half + NEW_MAX).map((i) => i.id);
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(expected);
    const firstDiscover = plan.cards.findIndex((c) => c.type === 'discover');
    const warm = plan.cards.slice(0, firstDiscover);
    expect(new Set(ids(warm))).toEqual(new Set(lesson.items.slice(0, half).map((i) => i.id)));
    checkShape(plan, 'milieu');
  });

  it('les éléments vus pas encore dus reçoivent quand même un exercice', () => {
    const p = midLesson(false);
    const plan = planDaily(p, today, seeded(1));
    for (const item of lesson.items.slice(0, half)) {
      const ex = plan.cards.filter((c) => c.item.id === item.id && !['speak', 'discover'].includes(c.type) && !isGame(c));
      expect(ex.length, item.id).toBe(1);
    }
  });

  it('une leçon de 6 à 8 éléments est toute vue en deux séances', () => {
    for (const l of lessons) {
      expect(l.items.length).toBeLessThanOrEqual(2 * NEW_MAX);
    }
    const p = midLesson(true);
    const plan = planDaily(p, today, seeded(1));
    expect(count(plan.cards, 'discover')).toBe(lesson.items.length - half);
  });
});

describe('séance du jour : comprendre, fabriquer, répondre', () => {
  it('leçon 1 finie : comprendre et fabriquer sur ses phrases modèles, répondre sur sa scène', () => {
    const p = lessonsLearned(1);
    const lessonIds = new Set([lessons[0].id]);
    for (const seed of [1, 2, 3, 4, 5]) {
      const plan = planDaily(p, today, seeded(seed));
      const hear = plan.cards.filter((c) => c.type === 'hear');
      const build = plan.cards.filter((c) => c.type === 'build');
      const reply = plan.cards.filter((c) => c.type === 'reply');
      expect(hear).toHaveLength(1);
      expect(build).toHaveLength(1);
      expect(reply).toHaveLength(1);
      // Jamais la même phrase dans comprendre et fabriquer.
      expect(hear[0].item.id).not.toBe(build[0].item.id);
      for (const c of [...hear, ...build]) {
        const pattern = PATTERNS.find((x) => x.id === c.item.id.split('#')[0])!;
        expect(lessonIds.has(pattern.lessonId)).toBe(true);
      }
      expect(reply[0].dialogueId).toBe(sceneOf(lessons[0].id)!.id);
      checkShape(plan, `graine ${seed}`);
    }
  });

  it('deux modèles différents dès qu’il y en a deux', () => {
    const p = lessonsLearned(3);
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const plan = planDaily(p, today, seeded(seed));
      const pattern = (t: CardType): string => plan.cards.find((c) => c.type === t)!.item.id.split('#')[0];
      expect(pattern('hear')).not.toBe(pattern('build'));
    }
  });

  it('les plus récents d’abord, et pas le même modèle à comprendre deux jours de suite', () => {
    const p = lessonsLearned(10);
    const recent = new Set(lessons.slice(8, 10).map((l) => l.id));
    let recentCount = 0;
    let total = 0;
    for (let d = 0; d < 12; d++) {
      const day = addDays(today, d);
      const q = { ...p, daysVisited: Array.from({ length: d }, (_, k) => addDays(today, k)) };
      const yesterday = { ...p, daysVisited: q.daysVisited.slice(0, -1) };
      const hearOf = (x: Progress, at: Day, seed: number): string =>
        planDaily(x, at, seeded(seed)).cards.find((c) => c.type === 'hear')!.item.id.split('#')[0];
      for (const seed of [1, 2, 3]) {
        const id = hearOf(q, day, seed);
        total++;
        if (recent.has(PATTERNS.find((x) => x.id === id)!.lessonId)) recentCount++;
      }
      if (d > 0) {
        const repeats = [1, 2, 3, 4, 5, 6, 7, 8].filter(
          (seed) => hearOf(q, day, seed) === hearOf(yesterday, addDays(today, d - 1), seed),
        ).length;
        expect(repeats, `jour ${d}`).toBeLessThan(8);
      }
    }
    expect(recentCount * 2).toBeGreaterThan(total);
  });

  it('aucune phrase modèle d’une leçon pas encore toute vue', () => {
    for (const [name, p] of allStates()) {
      for (const seed of [1, 2]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed));
        for (const c of plan.cards.filter((x) => x.type === 'hear' || x.type === 'build')) {
          const pattern = PATTERNS.find((x) => x.id === c.item.id.split('#')[0])!;
          const lesson = lessons.find((l) => l.id === pattern.lessonId)!;
          expect(lesson.items.every((i) => p.items[i.id] !== undefined), `${name} ${c.item.id}`).toBe(true);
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

describe('séance du jour : choix de l’exercice', () => {
  it('le dernier exercice d’un mot n’est pas redonné', () => {
    for (const item of programItems.slice(0, 40)) {
      for (const last of ['recognize', 'truefalse', 'listen', 'translate'] as const) {
        for (const seed of [1, 2, 3]) {
          const p = emptyProgress();
          p.items[item.id] = state(2, today, 0, last);
          p.lessonsDone = lessons.map((l) => l.id);
          const card = planDaily(p, today, seeded(seed)).cards.find((c) => c.item.id === item.id)!;
          expect(card.type, `${item.id} ${last}`).not.toBe(last);
        }
      }
    }
  });

  it('un mot qui résiste reçoit un exercice guidé, et passe en premier dans l’échauffement', () => {
    const p = emptyProgress();
    p.lessonsDone = lessons.map((l) => l.id);
    programItems.slice(0, 20).forEach((item, i) => {
      p.items[item.id] = state(i % 2 === 0 ? 1 : 4, addDays(today, -1 - i), i >= 12 ? 3 : 0);
    });
    for (const seed of [1, 2, 3, 4]) {
      const plan = planDaily(p, today, seeded(seed));
      const warm = plan.cards.filter((c) => p.items[c.item.id] && !['speak'].includes(c.type) && !isGame(c));
      expect(warm).toHaveLength(WARMUP_MAX);
      const warmIds = new Set(ids(warm));
      // Les 8 qui résistent sont à revoir ; les 6 plus anciens d'entre eux passent avant tous les autres.
      const difficult = programItems.slice(14, 20).map((i) => i.id);
      expect(warmIds).toEqual(new Set(difficult));
      for (const c of warm) expect(GUIDED, c.item.id).toContain(c.type);
    }
  });

  it('un élément de niveau 3 ou plus reçoit un exercice de production', () => {
    for (const item of programItems) {
      for (const level of [3, 4, 5] as const) {
        for (const seed of [1, 2]) {
          const p = emptyProgress();
          p.items[item.id] = state(level, today);
          p.lessonsDone = lessons.map((l) => l.id);
          const card = planDaily(p, today, seeded(seed)).cards.find((c) => c.item.id === item.id)!;
          expect(PRODUCTION, `${item.id} ${level}`).toContain(card.type);
          if (card.type === 'spell') expect(canSpell(item)).toBe(true);
        }
      }
    }
  });

  it('les sortes de l’échauffement varient : pas deux fois la même tant qu’une autre est possible', () => {
    const p = emptyProgress();
    p.lessonsDone = lessons.map((l) => l.id);
    programItems.slice(0, 30).forEach((item, i) => (p.items[item.id] = state(2, addDays(today, -1 - i))));
    for (const seed of [1, 2, 3]) {
      const warm = planDaily(p, today, seeded(seed)).cards.filter((c) => p.items[c.item.id] && c.type !== 'speak' && !isGame(c));
      expect(types(warm).size, `graine ${seed}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('une nouveauté : premier exercice guidé ; second sans épeler, et pour une phrase mot manquant, ordre ou traduire', () => {
    for (const lesson of lessons) {
      const p = emptyProgress();
      const index = lessons.indexOf(lesson);
      for (const l of lessons.slice(0, index)) for (const item of l.items) p.items[item.id] = state(3, addDays(today, 4));
      p.lessonsDone = lessons.slice(0, index).map((l) => l.id);
      const plan = planDaily(p, today, seeded(index + 1));
      for (const item of lesson.items.slice(0, NEW_MAX)) {
        const ex = plan.cards.filter((c) => c.item.id === item.id && !['discover', 'speak'].includes(c.type) && !isGame(c));
        expect(FIRST, item.id).toContain(ex[0].type);
        if (ex[1]) {
          expect(ex[1].type).not.toBe('spell');
          if (item.kind === 'phrase') expect(['gap', 'order', 'translate']).toContain(ex[1].type);
        }
      }
    }
  });
});

describe('séance du jour : bornes et variété sur des progressions variées', () => {
  it('au plus 24 cartes hors jeu, 4 découvertes, 6 dans l’échauffement ; jamais deux sortes de suite', () => {
    for (const [name, p] of allStates()) {
      for (const seed of [1, 2, 3]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed));
        checkShape(plan, name);
        checkDiscoverGroups(plan.cards, name);
        const rest = plan.cards.filter((c) => !isGame(c));
        expect(rest.length, name).toBeLessThanOrEqual(DAILY_CAP);
        expect(count(rest, 'discover'), name).toBeLessThanOrEqual(NEW_MAX);
        expect(count(rest, 'speak'), name).toBeLessThanOrEqual(p.settings.speakCards ? MAX_SPEAK : 0);
        expect(count(rest, 'scene'), name).toBeLessThanOrEqual(1);
        for (const t of ['hear', 'build', 'reply'] as const) expect(count(rest, t), name).toBeLessThanOrEqual(1);
        if (plan.cards.length >= 10) expect(types(plan.cards).size, name).toBeGreaterThanOrEqual(5);
        // Les cartes notées portent un élément du programme, sauf les cartes fabriquées (scène, modèles, répliques).
        for (const c of plan.cards) {
          if (!['scene', 'hear', 'build', 'reply'].includes(c.type)) expect(inProgram(c.item.id), name).toBe(true);
        }
      }
    }
  });

  it("60 jours d'absence avec tout à échéance : 6 révisions, les plus anciennes d'abord, une séance courte", () => {
    const start: Day = '2026-09-01';
    const p = emptyProgress();
    p.lessonsDone = lessons.map((l) => l.id);
    p.scenesHeard = DIALOGUES.map((d) => d.id);
    programItems.forEach((item, i) => {
      p.items[item.id] = state(((i % 5) + 1) as ItemState['level'], addDays(start, (i * 7) % 23));
    });
    const back = addDays(start, 60);
    const due = dueItems(p, back);
    expect(due.length).toBe(programItems.length);
    const plan = planDaily(p, back, seeded(1));
    expect(plan.kind).toBe('daily');
    expect(plan.scored).toBe(true);
    const warm = plan.cards.filter((c) => inProgram(c.item.id) && c.type !== 'speak' && !isGame(c));
    expect(new Set(ids(warm))).toEqual(new Set(due.slice(0, WARMUP_MAX).map((i) => i.id)));
    expect(plan.cards.filter((c) => !isGame(c)).length).toBeLessThanOrEqual(DAILY_CAP);
    expect(types(plan.cards).size).toBeGreaterThanOrEqual(5);
  });

  it('date reculée : aucune révision, pas d’erreur, la leçon suivante', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items) p.items[item.id] = state(1, '2026-12-11');
    p.lessonsDone = [lessons[0].id];
    const plan = planDaily(p, today, seeded(1));
    expect(count(plan.cards, 'discover')).toBe(NEW_MAX);
    expect(plan.lessonId).toBe(lessons[1].id);
  });

  it('progression réparée, toutes les leçons marquées faites mais rien d’appris : nouveautés de la première leçon', () => {
    const p = emptyProgress();
    p.lessonsDone = lessons.map((l) => l.id);
    const plan = planDaily(p, today, seeded(1));
    expect(plan.kind).toBe('daily');
    expect(plan.scored).toBe(true);
    expect(plan.lessonId).toBe(lessons[0].id);
    const fresh = lessons[0].items.slice(0, NEW_MAX).map((i) => i.id);
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(fresh);
  });

  it('leçon en cours toute vue mais pas marquée faite : nouveautés de la leçon suivante', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items) p.items[item.id] = state(1, addDays(today, 2));
    const plan = planDaily(p, today, seeded(1));
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(lessons[1].items.slice(0, NEW_MAX).map((i) => i.id));
    expect(plan.lessonId).toBe(lessons[1].id);
  });

  it('jamais 0 carte tant qu’il reste du contenu non vu', () => {
    for (let k = 0; k < lessons.length; k++) {
      const p = emptyProgress();
      for (const l of lessons.slice(0, k)) for (const item of l.items) p.items[item.id] = state(1, addDays(today, 2));
      const plan = planDaily(p, today, seeded(1));
      expect(plan.kind).toBe('daily');
      expect(plan.cards.length).toBeGreaterThan(0);
    }
  });
});

describe('séance du jour : programme fini', () => {
  it('rien à échéance : révision libre non notée, 6 éléments au hasard, comprendre, fabriquer, répondre, jeu', () => {
    const p = finishedProgress();
    const selections = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5]) {
      const plan = planDaily(p, today, seeded(seed));
      expect(plan.kind).toBe('review');
      expect(plan.scored).toBe(false);
      expect(plan.lessonId).toBeNull();
      const warm = plan.cards.filter((c) => inProgram(c.item.id) && c.type !== 'speak' && !isGame(c));
      expect(warm).toHaveLength(WARMUP_MAX);
      expect(new Set(ids(warm)).size).toBe(WARMUP_MAX);
      selections.add([...ids(warm)].sort().join(','));
      for (const t of ['hear', 'build', 'reply'] as const) expect(count(plan.cards, t)).toBe(1);
      expect(isGame(plan.cards.at(-1)!)).toBe(true);
      expect(types(plan.cards).size).toBeGreaterThanOrEqual(5);
      checkShape(plan, `graine ${seed}`);
    }
    expect(selections.size).toBeGreaterThan(1);
  });

  it('des éléments à échéance : séance du jour notée avec ces révisions', () => {
    const p = finishedProgress();
    p.items[programItems[3].id] = state(4, today);
    const plan = planDaily(p, today, seeded(1));
    expect(plan.kind).toBe('daily');
    expect(plan.scored).toBe(true);
    const warm = plan.cards.filter((c) => inProgram(c.item.id) && c.type !== 'speak' && !isGame(c));
    expect(ids(warm)).toEqual([programItems[3].id]);
    expect(types(plan.cards).size).toBeGreaterThanOrEqual(4);
  });

  it('moins de 6 éléments appris : tous, une seule fois', () => {
    const p = emptyProgress();
    const few = programItems.slice(0, 3);
    for (const item of few) p.items[item.id] = state(2, addDays(today, 3));
    p.lessonsDone = lessons.map((l) => l.id);
    const plan = planDaily(p, today, seeded(4));
    expect(plan.kind).toBe('review');
    const warm = plan.cards.filter((c) => inProgram(c.item.id) && c.type !== 'speak' && !isGame(c));
    expect([...ids(warm)].sort()).toEqual(few.map((i) => i.id).sort());
  });
});

describe('le jeu du jour', () => {
  it('dès la première séance, toujours en dernier', () => {
    expect(isGame(planDaily(emptyProgress(), today, seeded(1)).cards.at(-1)!)).toBe(true);
    for (const [name, p] of Object.entries(planStates())) {
      expect(isGame(planDaily(p, PLAN_DAY, seeded(1)).cards.at(-1)!), name).toBe(true);
    }
  });

  it('les jeux alternent selon le rang du jour, le même toute la journée', () => {
    const p = planStates()['mélange'];
    const game = (visited: Day[]): CardType => planDaily({ ...p, daysVisited: visited }, PLAN_DAY, seeded(1)).cards.at(-1)!.type;
    expect(game([])).toBe('match');
    expect(game([PLAN_DAY])).toBe('match');
    expect(game(['2026-11-30'])).toBe('memory');
    expect(game(['2026-11-30', PLAN_DAY])).toBe('memory');
    expect(game(['2026-11-29', '2026-11-30'])).toBe('match');
  });

  it('les mots du jeu viennent d’abord de la séance', () => {
    const p = planStates()['mélange'];
    const plan = planDaily(p, PLAN_DAY, seeded(2));
    const game = plan.cards.at(-1)!;
    const inSession = new Set(plan.cards.filter((c) => !isGame(c)).map((c) => c.item.id));
    const sessionWords = programItems.filter((i) => inSession.has(i.id) && i.kind === 'word' && i.en.length <= 16 && i.fr.length <= 16);
    const fromSession = game.group!.filter((i) => inSession.has(i.id)).length;
    expect(fromSession).toBe(Math.min(game.group!.length, sessionWords.length));
  });
});

describe('refaire ou faire une leçon', () => {
  it('la leçon en cours sur une progression vide : scène, toutes les nouveautés par 4, exercices variés, jeu', () => {
    const lesson = lessons[0];
    const plan = planLesson(emptyProgress(), lesson.id, seeded(1));
    expect(plan.kind).toBe('lesson');
    expect(plan.scored).toBe(true);
    expect(plan.lessonId).toBe(lesson.id);
    expect(plan.cards[0].type).toBe('scene');
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(lesson.items.map((i) => i.id));
    expect(plan.cards[1].type).toBe('discover');
    checkShape(plan, 'leçon');
    checkDiscoverGroups(plan.cards, 'leçon');
    expect(isGame(plan.cards.at(-1)!)).toBe(true);
    expect(types(plan.cards).size).toBeGreaterThanOrEqual(5);
    for (const item of lesson.items) {
      const ex = plan.cards.filter((c) => c.item.id === item.id && !['discover', 'speak'].includes(c.type) && !isGame(c));
      expect(ex.length, item.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('une leçon plus loin, avec les leçons d’avant faites : comprendre, fabriquer et répondre en plus', () => {
    const p = lessonsLearned(2);
    const plan = planLesson(p, lessons[2].id, seeded(1));
    for (const t of ['hear', 'build', 'reply'] as const) expect(count(plan.cards, t), t).toBe(1);
    checkShape(plan, 'leçon 3');
  });

  it('sans le micro, aucune carte parler', () => {
    const p = emptyProgress();
    p.settings.speakCards = false;
    expect(count(planLesson(p, lessons[0].id, seeded(1)).cards, 'speak')).toBe(0);
  });

  it('une leçon déjà faite : non notée, sans la scène', () => {
    const p = lessonsLearned(1);
    const plan = planLesson(p, lessons[0].id, seeded(1));
    expect(plan.scored).toBe(false);
    expect(count(plan.cards, 'scene')).toBe(0);
    checkShape(plan, 'refaite');
  });

  it('une leçon plus loin que la leçon en cours : erreur', () => {
    expect(() => planLesson(emptyProgress(), lessons[2].id, seeded(1))).toThrow(Error);
  });

  it('une leçon inconnue : erreur', () => {
    expect(() => planLesson(emptyProgress(), 'inconnue', seeded(1))).toThrow(Error);
  });
});

describe('revoir les mots qui résistent', () => {
  it('aucun mot qui résiste : séance vide', () => {
    const plan = planDifficult(lessonsLearned(3), seeded(1));
    expect(plan).toEqual({ kind: 'review', scored: true, lessonId: null, cards: [] });
  });

  it('au plus 10 mots, ceux qui ont le plus résisté, un exercice guidé puis un autre, sans jeu', () => {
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
      expect(plan.kind).toBe('review');
      expect(plan.scored).toBe(true);
      expect(plan.lessonId).toBeNull();
      expect(plan.cards.some(isGame)).toBe(false);
      expect(new Set(ids(plan.cards))).toEqual(new Set(expected));
      expect(plan.cards).toHaveLength(20);
      for (const id of expected) {
        const own = plan.cards.filter((c) => c.item.id === id);
        expect(own).toHaveLength(2);
        expect(GUIDED, id).toContain(own[0].type);
        expect(GUIDED, id).not.toContain(own[1].type);
        expect(isDifficult(p.items[id])).toBe(true);
      }
      checkShape(plan, `graine ${seed}`);
    }
  });
});

describe('annonce de la séance du jour', () => {
  /** Ce que le plan contient : nouveautés, éléments de l'échauffement (dus, ou tirés au hasard en révision libre). */
  function checkAgreement(p: Progress, day: Day, seed: number, label: string): void {
    const plan = planDaily(p, day, seeded(seed));
    const preview = previewDaily(p, day);
    expect(preview.kind, label).toBe(plan.kind);
    expect(preview.fresh, label).toBe(count(plan.cards, 'discover'));
    expect(preview.scene, label).toBe(plan.cards.some((c) => c.type === 'scene'));
    expect(preview.game, label).toBe(plan.cards.some(isGame));
    if (plan.kind === 'review') {
      const learned = programItems.filter((i) => p.items[i.id] !== undefined).length;
      expect(preview.review, label).toBe(Math.min(WARMUP_MAX, learned));
    } else {
      expect(preview.review, label).toBe(Math.min(WARMUP_MAX, dueItems(p, day).length));
      const dueInPlan = new Set(
        plan.cards.filter((c) => p.items[c.item.id] && isDue(p.items[c.item.id], day) && c.type !== 'speak' && !isGame(c)).map((c) => c.item.id),
      );
      expect(dueInPlan.size, label).toBeGreaterThanOrEqual(preview.review);
    }
  }

  it('annonce ce que le plan compose, sur toutes les progressions et plusieurs graines', () => {
    for (const [name, p] of allStates()) for (const seed of [1, 5, 9]) checkAgreement(p, PLAN_DAY, seed, name);
    checkAgreement(finishedProgress(), today, 3, 'fini');
  });

  it('leçon à moitié vue : rang, éléments vus et taille', () => {
    const half = Math.floor(lessons[1].items.length / 2);
    const p = lessonsLearned(1);
    lessons[1].items.slice(0, half).forEach((item) => (p.items[item.id] = state(2, addDays(today, 5))));
    const preview = previewDaily(p, today);
    expect(preview.lesson?.id).toBe(lessons[1].id);
    expect(preview.lessonIndex).toBe(2);
    expect(preview.lessonCount).toBe(lessons.length);
    expect(preview.lessonSeen).toBe(half);
    expect(preview.lessonSize).toBe(lessons[1].items.length);
  });

  it('programme fini : pas de leçon, rang 0', () => {
    const preview = previewDaily(finishedProgress(), today);
    expect(preview.lesson).toBeNull();
    expect(preview.lessonIndex).toBe(0);
    expect(preview.lessonSeen).toBe(0);
    expect(preview.lessonSize).toBe(0);
  });
});

describe('sans voix anglaise', () => {
  it('plus aucune carte écouter ni comprendre à l’oreille ; scène et répondre restent ; aucun doublon', () => {
    for (const [name, p] of allStates()) {
      const plan = planDaily(p, PLAN_DAY, seeded(3));
      const out = withoutListen(plan, seeded(1));
      expect(count(out.cards, 'listen'), name).toBe(0);
      expect(count(out.cards, 'hear'), name).toBe(0);
      expect(count(out.cards, 'spell'), name).toBe(0);
      expect(count(out.cards, 'scene'), name).toBe(count(plan.cards, 'scene'));
      expect(count(out.cards, 'reply'), name).toBe(count(plan.cards, 'reply'));
      checkFewestRepeats(out, name);
      expect({ ...out, cards: [] }).toEqual({ ...plan, cards: [] });
      // Une carte comprendre devient la carte fabriquer de la même phrase, sauf si elle y est déjà.
      for (const h of plan.cards.filter((c) => c.type === 'hear')) {
        expect(out.cards.some((c) => c.type === 'build' && c.item.id === h.item.id), name).toBe(true);
      }
    }
  });

  it('une carte écouter dont l’élément a déjà une carte reconnaître est retirée', () => {
    const item = programItems[0];
    const rng = seeded(2);
    const plan: SessionPlan = {
      kind: 'daily',
      scored: true,
      lessonId: null,
      cards: [
        { type: 'recognize', item, choices: pickChoices(item, 'fr', rng) },
        trueFalseCard(programItems[1], rng),
        { type: 'listen', item, choices: pickChoices(item, 'fr', rng) },
      ],
    };
    const out = withoutListen(plan, seeded(1));
    expect(out.cards.map(key)).toEqual([`recognize:${item.id}`, `truefalse:${programItems[1].id}`]);
  });

  it('épeler devient traduire, ou disparaît si l’élément a déjà sa carte traduire ; vrai ou faux reste', () => {
    const [a, b] = programItems.filter(canSpell);
    const rng = seeded(4);
    const translateB: Card = { type: 'translate', item: b, choices: pickChoices(b, 'en', rng) };
    const tf = trueFalseCard(a, rng);
    const plan: SessionPlan = {
      kind: 'daily',
      scored: true,
      lessonId: null,
      cards: [spellCard(a, rng), translateB, tf, spellCard(b, rng)],
    };
    const out = withoutListen(plan, seeded(2));
    expect(count(out.cards, 'spell')).toBe(0);
    expect(new Set(out.cards.map(key))).toEqual(new Set([`translate:${a.id}`, `translate:${b.id}`, `truefalse:${a.id}`]));
    checkFewestRepeats(out, 'épeler');
    const fromSpell = out.cards.find((c) => c.type === 'translate' && c.item.id === a.id)!;
    expect(fromSpell.choices).toHaveLength(3);
    expect(fromSpell.choices).toContain(a.en);
    expect(out.cards).toContain(translateB);
    expect(out.cards).toContain(tf);
  });

  it('sans carte à remplacer, la séance ne change pas', () => {
    const [a, b, c] = programItems;
    const rng = seeded(5);
    const plan: SessionPlan = {
      kind: 'daily',
      scored: true,
      lessonId: null,
      cards: [
        { type: 'recognize', item: a, choices: pickChoices(a, 'fr', rng) },
        trueFalseCard(b, rng),
        { type: 'translate', item: c, choices: pickChoices(c, 'en', rng) },
      ],
    };
    expect(withoutListen(plan, seeded(1))).toEqual(plan);
  });
});

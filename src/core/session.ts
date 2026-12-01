import type { Item, Lesson } from '../content/types';
import { allLessons } from '../content';
import type { Day } from './dates';
import type { Progress } from './progress';
import { isDue, type ItemState } from './srs';
import { pickChoices, shuffle, type Rng } from './choices';
import { canSpell, gameCard, gapCard, spellCard, trueFalseCard } from './exercises';

/** Toutes les sortes de carte. */
export const CARD_TYPES = [
  'discover',
  'recognize',
  'listen',
  'translate',
  'order',
  'speak',
  'truefalse',
  'gap',
  'spell',
  'match',
  'memory',
  'scene',
  'hear',
  'build',
  'reply',
] as const;
export type CardType = (typeof CARD_TYPES)[number];
/**
 * `choices` : les 3 choix d'un choix multiple, le français montré d'un vrai ou faux, les 3 mots d'un mot manquant,
 * les tuiles d'épeler, les 3 français de comprendre à l'oreille, les étiquettes de fabriquer, les 3 répliques de
 * répondre ; vide sinon.
 * Les cartes `scene`, `hear`, `build` et `reply` portent un élément fabriqué, absent du programme : son identifiant
 * est celui de la scène, ou contient « # » (modèle ou scène, puis rang du morceau ou de la réplique).
 */
export interface Card {
  type: CardType;
  item: Item;
  choices: string[];
  /** Les mots d'un jeu (relier, paires cachées) ; `item` est le premier. */
  group?: Item[];
  /** Mot manquant : rang du mot retiré dans `tokens(item)`. */
  gapIndex?: number;
  /** Comprendre et fabriquer : la phrase entière ; répondre : la réplique de l'autre personne, juste avant. */
  sentence?: { en: string; fr: string };
  /** Écouter la scène et répondre : l'identifiant de la scène. */
  dialogueId?: string;
  /** Répondre : le rang de la réplique à dire dans la scène. */
  turn?: number;
}
/** Résultat d'une carte, au premier essai seulement. */
export interface CardResult {
  itemId: string;
  type: CardType;
  correct: boolean;
}
export type SessionKind = 'daily' | 'lesson' | 'review';
export interface SessionPlan {
  kind: SessionKind;
  scored: boolean;
  lessonId: string | null;
  cards: Card[];
}

export const MAX_REVIEW = 8,
  MAX_NEW = 4,
  PLANNED_CARDS = 16,
  MAX_SPEAK = 2;

/** Une carte, avec ses 3 choix pour les choix multiples. */
function card(type: CardType, item: Item, rng: Rng): Card {
  let choices: string[] = [];
  if (type === 'recognize' || type === 'listen') choices = pickChoices(item, 'fr', rng);
  else if (type === 'translate') choices = pickChoices(item, 'en', rng);
  return { type, item, choices };
}

/** La carte d'une révision, selon le niveau de l'élément. */
function reviewCard(item: Item, s: ItemState, rng: Rng): Card {
  if (s.level <= 2) return rng() < 0.5 ? trueFalseCard(item, rng) : card('recognize', item, rng);
  if (item.kind === 'phrase') {
    const gap = s.level === 3 ? gapCard(item, rng) : null;
    return gap ?? card('order', item, rng);
  }
  if (s.level === 3) return card('listen', item, rng);
  if (canSpell(item) && rng() < 0.5) return spellCard(item, rng);
  return card('translate', item, rng);
}

/**
 * Première leçon absente de lessonsDone qui a encore au moins un élément pas vu ; null s'il n'y en a aucune.
 * Une leçon toute vue mais non marquée faite (données réparées) est sautée, pour ne jamais donner une séance vide.
 */
export function currentLesson(p: Progress): Lesson | null {
  return (
    allLessons().find(
      (l) => !p.lessonsDone.includes(l.id) && l.items.some((item) => p.items[item.id] === undefined),
    ) ?? null
  );
}

/**
 * Première leçon, dans l'ordre du programme, qui a encore un élément pas vu, faite ou non ; null s'il n'y en a aucune.
 * Sert quand une progression réparée dit toutes les leçons faites alors que des éléments n'ont jamais été vus.
 */
function firstUnseenLesson(p: Progress): Lesson | null {
  return allLessons().find((l) => l.items.some((item) => p.items[item.id] === undefined)) ?? null;
}

/** Les éléments appris qui existent dans le programme, triés par échéance puis dans l'ordre du programme. */
function learnedByDue(p: Progress): Item[] {
  const program = allLessons().flatMap((l) => l.items);
  return program
    .filter((item) => p.items[item.id] !== undefined)
    .map((item, order) => ({ item, order, due: p.items[item.id].due }))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.order - b.order))
    .map((x) => x.item);
}

/** Échéance la plus ancienne d'abord, puis ordre du programme. */
export function dueItems(p: Progress, today: Day): Item[] {
  return learnedByDue(p).filter((item) => isDue(p.items[item.id], today));
}

function reviewCards(p: Progress, items: Item[], rng: Rng): Card[] {
  return items.map((item) => reviewCard(item, p.items[item.id], rng));
}

/**
 * Ajoute le jeu du jour après toutes les cartes, parmi les jeux ouverts. Le rang du jour compte aujourd'hui une seule
 * fois, pour que le jeu reste le même toute la journée.
 */
function withGame(p: Progress, today: Day, cards: Card[], rng: Rng): Card[] {
  if (cards.length === 0) return cards;
  const preferred = [...new Set(cards.map((c) => c.item))];
  const dayCount = p.daysVisited.filter((d) => d !== today).length + 1;
  const game = gameCard(p, preferred, dayCount, rng);
  return game ? [...cards, game] : cards;
}

function speakCards(p: Progress, items: Item[], rng: Rng): Card[] {
  if (!p.settings.speakCards) return [];
  return items.slice(0, MAX_SPEAK).map((item) => card('speak', item, rng));
}

/** Les éléments que la séance du jour contiendrait : le calcul commun à planDaily et previewDaily. */
type DailySelection =
  | { kind: 'daily'; reviews: Item[]; fresh: Item[]; lesson: Lesson | null }
  /** Révision libre : `learned` est l'ensemble dans lequel on tire au hasard (vide : séance vide). */
  | { kind: 'review'; learned: Item[] };

function selectDaily(p: Progress, today: Day): DailySelection {
  const reviews = dueItems(p, today).slice(0, MAX_REVIEW);
  let lesson = currentLesson(p);

  if (lesson === null && reviews.length === 0) {
    const learned = learnedByDue(p);
    if (learned.length > 0) return { kind: 'review', learned };
    // Rien d'appris mais toutes les leçons marquées faites (progression réparée) : ne jamais rendre une séance vide.
    lesson = firstUnseenLesson(p);
    if (lesson === null) return { kind: 'review', learned: [] };
  }

  const newCount = Math.min(MAX_NEW, Math.floor((PLANNED_CARDS - reviews.length) / 2));
  const fresh = (lesson?.items ?? []).filter((item) => p.items[item.id] === undefined).slice(0, newCount);
  return { kind: 'daily', reviews, fresh, lesson };
}

/** La séance du jour, ou la révision libre quand le programme est fini. */
export function planDaily(p: Progress, today: Day, rng: Rng): SessionPlan {
  const sel = selectDaily(p, today);
  if (sel.kind === 'review') {
    // Révision libre, non notée : 8 éléments appris tirés au hasard, pour ne pas revoir toujours les mêmes.
    const picked = sel.learned.length > 0 ? shuffle(sel.learned, rng).slice(0, MAX_REVIEW) : [];
    const cards = withGame(p, today, reviewCards(p, picked, rng), rng);
    return { kind: 'review', scored: false, lessonId: null, cards };
  }
  const { reviews, fresh, lesson } = sel;

  const cards = reviewCards(p, reviews, rng);
  for (const item of fresh) cards.push(card('discover', item, rng));
  for (const item of fresh) cards.push(card('recognize', item, rng));
  for (const item of fresh) {
    if (cards.length >= PLANNED_CARDS) break;
    cards.push(card('listen', item, rng));
  }
  cards.push(...speakCards(p, fresh, rng));

  return {
    kind: 'daily',
    scored: true,
    lessonId: fresh.length > 0 && lesson ? lesson.id : null,
    cards: withGame(p, today, cards, rng),
  };
}

/** Ce que la séance du jour contiendra, en nombre d'éléments (pas de cartes). */
export interface DailyPreview {
  kind: 'daily' | 'review';
  fresh: number;
  review: number;
  lesson: Lesson | null;
  /** Rang de la leçon en cours à partir de 1 ; 0 si le programme est fini. */
  lessonIndex: number;
  lessonCount: number;
  lessonSeen: number;
  lessonSize: number;
}

export function previewDaily(p: Progress, today: Day): DailyPreview {
  const sel = selectDaily(p, today);
  const lessons = allLessons();
  const lesson = currentLesson(p);
  const base = {
    lesson,
    lessonIndex: lesson ? lessons.indexOf(lesson) + 1 : 0,
    lessonCount: lessons.length,
    lessonSeen: lesson ? lesson.items.filter((item) => p.items[item.id] !== undefined).length : 0,
    lessonSize: lesson ? lesson.items.length : 0,
  };
  if (sel.kind === 'review') {
    return { ...base, kind: 'review', fresh: 0, review: Math.min(MAX_REVIEW, sel.learned.length) };
  }
  return { ...base, kind: 'daily', fresh: sel.fresh.length, review: sel.reviews.length };
}

/** Sans voix anglaise, le type qui remplace une carte qui demande d'entendre le mot. */
const UNHEARD: Partial<Record<CardType, CardType>> = { listen: 'recognize', spell: 'translate' };

/**
 * Sans voix anglaise : une carte écouter serait un tirage au hasard, et épeler demanderait d'écrire un mot qu'on
 * n'entend pas. Une carte écouter devient une carte reconnaître (l'anglais est affiché), une carte épeler une carte
 * traduire (choix tirés avec `rng`) ; elle est retirée si son élément a déjà une carte de ce type dans la séance.
 * Une même paire (élément, type) n'apparaît donc jamais deux fois. Le reste de la séance ne change pas.
 */
export function withoutListen(plan: SessionPlan, rng: Rng): SessionPlan {
  const present = new Set(plan.cards.map((c) => `${c.type}:${c.item.id}`));
  const cards: Card[] = [];
  for (const c of plan.cards) {
    const type = UNHEARD[c.type];
    if (type === undefined) {
      cards.push(c);
      continue;
    }
    const key = `${type}:${c.item.id}`;
    if (present.has(key)) continue;
    present.add(key);
    cards.push(type === 'recognize' ? { ...c, type } : card(type, c.item, rng));
  }
  return { ...plan, cards };
}

export function planLesson(p: Progress, lessonId: string, rng: Rng): SessionPlan {
  const lesson = allLessons().find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`Leçon inconnue : ${lessonId}`);
  const done = p.lessonsDone.includes(lessonId);
  if (!done && currentLesson(p)?.id !== lessonId) {
    throw new Error(`Leçon pas encore ouverte : ${lessonId}`);
  }

  const items = lesson.items;
  const cards: Card[] = [
    ...items.map((item) => card('discover', item, rng)),
    ...items.map((item) => card('recognize', item, rng)),
    ...items.map((item) => card(item.kind === 'phrase' ? 'order' : 'listen', item, rng)),
    ...speakCards(p, items, rng),
  ];
  return { kind: 'lesson', scored: !done, lessonId, cards };
}

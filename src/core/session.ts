import type { Item, Lesson } from '../content/types';
import { allLessons } from '../content';
import type { Day } from './dates';
import type { Progress } from './progress';
import { isDue, type ItemState } from './srs';
import { pickChoices, shuffle, type Rng } from './choices';

export type CardType = 'discover' | 'recognize' | 'listen' | 'translate' | 'order' | 'speak';
/** `choices` est vide hors choix multiples. */
export interface Card {
  type: CardType;
  item: Item;
  choices: string[];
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

/** Le type de carte d'une révision, selon le niveau de l'élément. */
function reviewType(item: Item, s: ItemState): CardType {
  if (item.kind === 'phrase' && s.level >= 3) return 'order';
  if (s.level <= 2) return 'recognize';
  if (s.level === 3) return 'listen';
  return 'translate';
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
  return items.map((item) => card(reviewType(item, p.items[item.id]), item, rng));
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

export function planDaily(p: Progress, today: Day, rng: Rng): SessionPlan {
  const sel = selectDaily(p, today);
  if (sel.kind === 'review') {
    // Révision libre, non notée : 8 éléments appris tirés au hasard, pour ne pas revoir toujours les mêmes.
    const picked = sel.learned.length > 0 ? shuffle(sel.learned, rng).slice(0, MAX_REVIEW) : [];
    return { kind: 'review', scored: false, lessonId: null, cards: reviewCards(p, picked, rng) };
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
    cards,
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

/**
 * Sans voix anglaise : une carte écouter serait un tirage au hasard. Elle est retirée si son élément a déjà une
 * carte reconnaître dans la séance, sinon elle devient une carte reconnaître (l'anglais est affiché). Une même
 * paire (élément, type) n'apparaît donc jamais deux fois. Le reste de la séance ne change pas.
 */
export function withoutListen(plan: SessionPlan): SessionPlan {
  const recognized = new Set(plan.cards.filter((c) => c.type === 'recognize').map((c) => c.item.id));
  const cards: Card[] = [];
  for (const c of plan.cards) {
    if (c.type !== 'listen') cards.push(c);
    else if (!recognized.has(c.item.id)) {
      recognized.add(c.item.id);
      cards.push({ ...c, type: 'recognize' });
    }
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

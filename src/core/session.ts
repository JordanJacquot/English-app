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

export function planDaily(p: Progress, today: Day, rng: Rng): SessionPlan {
  const reviews = dueItems(p, today).slice(0, MAX_REVIEW);
  let lesson = currentLesson(p);

  if (lesson === null && reviews.length === 0) {
    // Révision libre, non notée : 8 éléments appris tirés au hasard, pour ne pas revoir toujours les mêmes.
    const learned = learnedByDue(p);
    if (learned.length > 0) {
      const picked = shuffle(learned, rng).slice(0, MAX_REVIEW);
      return { kind: 'review', scored: false, lessonId: null, cards: reviewCards(p, picked, rng) };
    }
    // Rien d'appris mais toutes les leçons marquées faites (progression réparée) : ne jamais rendre une séance vide.
    lesson = firstUnseenLesson(p);
    if (lesson === null) return { kind: 'review', scored: false, lessonId: null, cards: [] };
  }

  const newCount = Math.min(MAX_NEW, Math.floor((PLANNED_CARDS - reviews.length) / 2));
  const fresh = (lesson?.items ?? []).filter((item) => p.items[item.id] === undefined).slice(0, newCount);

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

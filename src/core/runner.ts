import type { Card, CardResult, CardType, SessionPlan } from './session';

/**
 * Cartes montrées au plus dans une séance du jour ou de révision, jeu du jour non compris : les cartes prévues
 * (DAILY_CAP au plus) et quelques cartes ratées remises.
 */
export const HARD_CAP = 26;

export interface RunnerState {
  plan: SessionPlan;
  queue: Card[];
  index: number;
  shown: number;
  results: CardResult[];
  answered: boolean;
  done: boolean;
}

/** Les cartes remises une fois en fin de file quand elles sont ratées. */
const REQUEUED: ReadonlySet<CardType> = new Set<CardType>([
  'recognize',
  'listen',
  'translate',
  'order',
  'truefalse',
  'gap',
  'spell',
  'hear',
  'build',
  'reply',
]);
/**
 * Les cartes toujours enregistrées comme réussies : découvrir et écouter la scène, où il n'y a rien à trouver, et
 * les jeux, où tâtonner fait partie du jeu.
 */
const ALWAYS_RIGHT: ReadonlySet<CardType> = new Set<CardType>(['discover', 'scene', 'match', 'memory']);

export function startRunner(plan: SessionPlan): RunnerState {
  const empty = plan.cards.length === 0;
  return {
    plan,
    queue: [...plan.cards],
    index: 0,
    shown: empty ? 0 : 1,
    results: [],
    answered: false,
    done: empty,
  };
}

export function currentCard(s: RunnerState): Card | null {
  return s.done ? null : (s.queue[s.index] ?? null);
}

const isGame = (c: Card): boolean => c.type === 'match' || c.type === 'memory';

/**
 * Note la carte courante ; une carte ratée est remise une fois en fin de file, avant le jeu du jour qui reste la
 * dernière carte. Le plafond compte les cartes hors jeux : le jeu ne prend la place d'aucune remise.
 */
export function answer(s: RunnerState, correct: boolean): RunnerState {
  const card = currentCard(s);
  if (card === null || s.answered) return s;
  const retry = s.results.some((r) => r.itemId === card.item.id && r.type === card.type);
  if (retry) return { ...s, answered: true };

  const ok = ALWAYS_RIGHT.has(card.type) || correct;
  const results = [...s.results, { itemId: card.item.id, type: card.type, correct: ok }];
  let queue = s.queue;
  const capped = s.plan.kind !== 'lesson';
  const counted = s.queue.filter((c) => !isGame(c)).length;
  if (!ok && REQUEUED.has(card.type) && (!capped || counted + 1 <= HARD_CAP)) {
    let at = s.queue.length;
    while (at > s.index + 1 && isGame(s.queue[at - 1])) at--;
    queue = [...s.queue.slice(0, at), card, ...s.queue.slice(at)];
  }
  return { ...s, results, queue, answered: true };
}

/** Passe à la carte suivante, ou termine. Sans effet avant la réponse. */
export function next(s: RunnerState): RunnerState {
  if (s.done || !s.answered) return s;
  return advance(s, s.index + 1, s.queue);
}

function advance(s: RunnerState, index: number, queue: Card[]): RunnerState {
  if (index >= queue.length) return { ...s, queue, index, answered: false, done: true };
  return { ...s, queue, index, shown: s.shown + 1, answered: false };
}

/**
 * Retire la carte courante sans résultat ni remise et passe à la suivante (une carte qu'on ne peut pas montrer).
 * Sans effet une fois la carte répondue ou la séance finie.
 */
export function skipCard(s: RunnerState): RunnerState {
  if (s.done || s.answered) return s;
  const queue = [...s.queue.slice(0, s.index), ...s.queue.slice(s.index + 1)];
  return advance(s, s.index, queue);
}

/** Retire les cartes speak restantes ; si la courante en est une, passe à la suivante. */
export function dropSpeak(s: RunnerState): RunnerState {
  if (s.done) return s;
  const current = s.queue[s.index];
  const dropCurrent = current.type === 'speak' && !s.answered;
  const start = dropCurrent ? s.index : s.index + 1;
  const queue = [...s.queue.slice(0, start), ...s.queue.slice(start).filter((c) => c.type !== 'speak')];
  if (dropCurrent) return advance(s, s.index, queue);
  return { ...s, queue };
}

/** Avancement de 0 à 1 pour la barre. */
export function ratio(s: RunnerState): number {
  if (s.done) return 1;
  if (s.queue.length === 0) return 0;
  return s.index / s.queue.length;
}

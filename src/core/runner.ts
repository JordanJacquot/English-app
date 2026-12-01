import type { Card, CardResult, SessionPlan } from './session';

/** Cartes montrées au plus dans une séance du jour ou de révision. */
export const HARD_CAP = 20;

export interface RunnerState {
  plan: SessionPlan;
  queue: Card[];
  index: number;
  shown: number;
  results: CardResult[];
  answered: boolean;
  done: boolean;
}

const REQUEUED = new Set(['recognize', 'listen', 'translate', 'order']);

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

/** Note la carte courante ; une carte ratée est remise une fois en fin de file. */
export function answer(s: RunnerState, correct: boolean): RunnerState {
  const card = currentCard(s);
  if (card === null || s.answered) return s;
  const retry = s.results.some((r) => r.itemId === card.item.id && r.type === card.type);
  if (retry) return { ...s, answered: true };

  const ok = card.type === 'discover' ? true : correct;
  const results = [...s.results, { itemId: card.item.id, type: card.type, correct: ok }];
  let queue = s.queue;
  const capped = s.plan.kind !== 'lesson';
  if (!ok && REQUEUED.has(card.type) && (!capped || s.queue.length + 1 <= HARD_CAP)) {
    queue = [...s.queue, card];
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

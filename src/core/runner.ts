import {
  CHOICE_RUN_MAX,
  CHOICE_SHARE_MAX,
  GESTURE_OF,
  choiceShare,
  exerciseCards,
  type Card,
  type CardResult,
  type CardType,
  type SessionPlan,
} from './session';

/**
 * Cartes montrées au plus dans une séance du jour, de révision ou en plus, jeux non compris : les cartes prévues
 * (DAILY_CAP au plus, soit 20) et au plus 3 cartes ratées remises, pour que la séance reste courte même quand
 * l'élève se trompe souvent. Une carte ratée qui n'est plus remise reste comptée fausse (premier essai).
 */
export const HARD_CAP = 23;

export interface RunnerState {
  plan: SessionPlan;
  queue: Card[];
  index: number;
  shown: number;
  results: CardResult[];
  answered: boolean;
  done: boolean;
}

/** Les cartes remises une fois, plus loin dans la file, quand elles sont ratées. */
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
const isChoice = (c: Card): boolean => GESTURE_OF[c.type] === 'choisir';

/** Une carte ratée revient REQUEUE_GAP cartes plus loin ; sa place peut être décalée d'au plus REQUEUE_SHIFT. */
export const REQUEUE_GAP = 4,
  REQUEUE_SHIFT = 2;

/**
 * Vrai si la carte peut être glissée au rang `at` de la file : pas à côté d'une carte de même sorte, et sans faire
 * une suite de plus de CHOICE_RUN_MAX cartes « choisir ».
 */
function fitsAt(queue: Card[], at: number, card: Card): boolean {
  if (queue[at - 1]?.type === card.type || queue[at]?.type === card.type) return false;
  if (!isChoice(card)) return true;
  let run = 1;
  for (let i = at - 1; i >= 0 && isChoice(queue[i]); i--) run++;
  for (let i = at; i < queue.length && isChoice(queue[i]); i++) run++;
  return run <= CHOICE_RUN_MAX;
}

/**
 * Où remettre une carte ratée : REQUEUE_GAP cartes après la carte courante (ou juste avant le jeu final s'il en
 * reste moins), décalée d'au plus REQUEUE_SHIFT places pour ne coller aucune carte de même sorte ni faire une
 * quatrième carte « choisir » à la suite ; sinon juste avant le jeu final. null si aucune de ces places ne convient :
 * la carte n'est pas remise (la variété passe avant).
 */
function requeueAt(queue: Card[], index: number, card: Card): number | null {
  let end = queue.length;
  while (end > index + 1 && isGame(queue[end - 1])) end--;
  const preferred = Math.min(index + REQUEUE_GAP, end);
  const tries = [preferred];
  for (let d = 1; d <= REQUEUE_SHIFT; d++) tries.push(preferred + d, preferred - d);
  tries.push(end);
  return tries.find((at) => at > index && at <= end && fitsAt(queue, at, card)) ?? null;
}

/**
 * Note la carte courante ; une carte ratée est remise une fois, quelques cartes plus loin (requeueAt), toujours
 * avant le jeu final qui reste la dernière carte. Le plafond compte les cartes hors jeux : les jeux ne prennent la
 * place d'aucune remise. Une carte « choisir » n'est remise que si la part de « choisir » de la séance jouée reste
 * sous CHOICE_SHARE_MAX, ou sous la part prévue si elle est plus haute.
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
  if (!ok && REQUEUED.has(card.type) && (!capped || counted + 1 <= HARD_CAP) && shareAllows(s, card)) {
    const at = requeueAt(s.queue, s.index, card);
    if (at !== null) queue = [...s.queue.slice(0, at), card, ...s.queue.slice(at)];
  }
  return { ...s, results, queue, answered: true };
}

/** Vrai si remettre cette carte garde la part de « choisir » sous CHOICE_SHARE_MAX (ou sous celle du plan). */
function shareAllows(s: RunnerState, card: Card): boolean {
  if (!isChoice(card)) return true;
  const ex = exerciseCards(s.queue);
  const after = (ex.filter(isChoice).length + 1) / (ex.length + 1);
  return after <= Math.max(CHOICE_SHARE_MAX, choiceShare(s.plan.cards)) + 1e-9;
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

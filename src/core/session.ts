import type { Item, Lesson } from '../content/types';
import { allLessons } from '../content';
import { PATTERNS } from '../content/patterns';
import type { Pattern } from '../content/patterns/types';
import { DIALOGUES, sceneOf } from '../content/dialogues';
import type { Dialogue } from '../content/dialogues/types';
import type { Day } from './dates';
import type { Progress } from './progress';
import { isDue, type ItemState } from './srs';
import { pickChoices, shuffle, type Rng } from './choices';
import {
  buildCardAt,
  canBuildAt,
  canHear,
  canSpell,
  gameCard,
  gapCard,
  hearCardAt,
  replyCard,
  replyTurns,
  sceneCard,
  spellCard,
  trueFalseCard,
} from './exercises';
import { isDifficult } from './skills';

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
/** `extra` : une séance en plus (les mots qui résistent), qui ne tient pas lieu de séance du jour. */
export type SessionKind = 'daily' | 'lesson' | 'review' | 'extra';
export interface SessionPlan {
  kind: SessionKind;
  scored: boolean;
  lessonId: string | null;
  cards: Card[];
  /**
   * La même séance composée pour un téléphone sans voix anglaise (ni écouter, ni épeler, ni comprendre à l'oreille),
   * avec les mêmes règles : withoutListen la prend à la place de `cards`.
   */
  voiceless?: Card[];
}

/**
 * Au plus NEW_MAX nouveautés par séance ; au plus DAILY_CAP cartes dans une séance du jour, jeu non compris ; au
 * plus MAX_SPEAK cartes dire ; au plus WARMUP_FIRST révisions avant la leçon (scène ou première découverte) ; au
 * plus PRACTICE_MAX cartes comprendre, autant de fabriquer et de répondre.
 */
export const NEW_MAX = 4,
  DAILY_CAP = 20,
  MAX_SPEAK = 2,
  WARMUP_FIRST = 3,
  PRACTICE_MAX = 2;

/** La famille « choix » : les exercices où l'on choisit parmi des propositions. */
export const CHOICE_FAMILY: readonly CardType[] = ['recognize', 'truefalse', 'listen', 'translate'];
/** Jamais plus de CHOICE_RUN_MAX cartes de la famille « choix » à la suite. */
export const CHOICE_RUN_MAX = 2;
/** Au plus cette part de cartes « choix » parmi les exercices d'une séance d'au moins CHOICE_SHARE_FROM exercices. */
export const CHOICE_SHARE_MAX = 0.45;
export const CHOICE_SHARE_FROM = 10;

/**
 * Le rattrapage : selon le nombre de mots dus avant la séance (au plus `maxDue`), combien de révisions et de
 * nouveautés. Plus il y a de retard, plus on révise et moins on découvre. Au-delà de 45 mots dus (et non 60) : la
 * simulation montre que la pile de mots dus se stabilise juste sous ce seuil ; à 60 elle dépassait 60 au jour 60.
 */
export const CATCH_UP: readonly { maxDue: number; reviews: number; fresh: number }[] = [
  { maxDue: 12, reviews: 6, fresh: 4 },
  { maxDue: 30, reviews: 8, fresh: 4 },
  { maxDue: 45, reviews: 10, fresh: 2 },
  { maxDue: Infinity, reviews: 12, fresh: 0 },
];
/** À partir de ce nombre de mots qui résistent, au plus SLOW_FRESH nouveautés par séance. */
export const DIFFICULT_SLOWDOWN = 12,
  SLOW_FRESH = 2;

/** Au plus DIFFICULT_MAX mots dans la séance « revoir les mots qui résistent ». */
const DIFFICULT_MAX = 10;
/** Le premier exercice d'une nouveauté, le jour où elle est découverte. */
const FIRST_NEW: readonly CardType[] = ['recognize', 'truefalse', 'listen'];
/** Les exercices de production : ceux d'un mot de niveau 3 ou plus. */
const PRODUCTION: readonly CardType[] = ['translate', 'spell', 'order'];
const GAMES: readonly CardType[] = ['match', 'memory'];

const isChoice = (t: CardType): boolean => CHOICE_FAMILY.includes(t);

/** Une carte simple, avec ses 3 choix pour les choix multiples. */
function card(type: CardType, item: Item, rng: Rng): Card {
  let choices: string[] = [];
  if (type === 'recognize' || type === 'listen') choices = pickChoices(item, 'fr', rng);
  else if (type === 'translate') choices = pickChoices(item, 'en', rng);
  return { type, item, choices };
}

/** Un élément de la liste, au hasard. */
function pick<T>(list: readonly T[], rng: Rng): T {
  return list[Math.floor(rng() * list.length)];
}

const lessonRank = (lessonId: string): number => allLessons().findIndex((l) => l.id === lessonId);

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

/** Première leçon, dans l'ordre du programme, qui a encore un élément pas vu, faite ou non ; null s'il n'y en a aucune. */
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

/** Les mots à revoir : ceux qui résistent d'abord, puis les plus anciens, puis l'ordre du programme. */
function reviewOrder(p: Progress, today: Day): Item[] {
  const due = dueItems(p, today);
  const hard = due.filter((item) => isDifficult(p.items[item.id]));
  return [...hard, ...due.filter((item) => !hard.includes(item))];
}

/** Le rattrapage du jour : combien de révisions et de nouveautés, selon les mots dus et ceux qui résistent. */
export function dailyQuota(p: Progress, today: Day): { reviews: number; fresh: number } {
  const due = dueItems(p, today).length;
  const step = CATCH_UP.find((s) => due <= s.maxDue) ?? CATCH_UP[CATCH_UP.length - 1];
  const difficult = Object.values(p.items).filter(isDifficult).length;
  const fresh = difficult >= DIFFICULT_SLOWDOWN ? Math.min(step.fresh, SLOW_FRESH) : step.fresh;
  return { reviews: step.reviews, fresh };
}

/** Vrai si un mot manquant peut être tiré pour cette phrase (sans hasard : la réponse ne dépend que de la phrase). */
const gapViable = new Map<string, boolean>();
function canGap(item: Item): boolean {
  let ok = gapViable.get(item.id);
  if (ok === undefined) {
    ok = gapCard(item, () => 0) !== null;
    gapViable.set(item.id, ok);
  }
  return ok;
}

/** Les exercices qui demandent d'entendre l'anglais : retirés des choix sans voix anglaise. */
const NEEDS_VOICE: readonly CardType[] = ['listen', 'spell', 'hear'];

/**
 * Les exercices possibles pour un élément déjà vu. Un mot : reconnaître, vrai ou faux, écouter, traduire, épeler
 * (mot court). Une phrase : reconnaître, vrai ou faux, écouter, mot manquant si possible, remettre dans l'ordre,
 * traduire. Sans voix anglaise : ni écouter ni épeler.
 */
function candidates(item: Item, voice: boolean): CardType[] {
  const all: CardType[] =
    item.kind === 'word'
      ? ['recognize', 'truefalse', 'listen', 'translate', ...(canSpell(item) ? ['spell' as const] : [])]
      : ['recognize', 'truefalse', 'listen', ...(canGap(item) ? ['gap' as const] : []), 'order', 'translate'];
  return voice ? all : all.filter((t) => !NEEDS_VOICE.includes(t));
}

/** Les exercices guidés, pour un mot qui résiste : reconnaître, vrai ou faux, écouter, et mot manquant d'une phrase. */
function guided(item: Item): CardType[] {
  return ['recognize', 'truefalse', 'listen', ...(item.kind === 'phrase' && canGap(item) ? ['gap' as const] : [])];
}

/**
 * Ce que les règles permettent pour un élément déjà vu : son dernier exercice écarté s'il reste au moins deux autres
 * sortes, puis seulement les guidés s'il résiste, ou seulement la production à partir du niveau 3, quand il y en a.
 */
function allowedFor(item: Item, s: ItemState, voice: boolean): CardType[] {
  let options = candidates(item, voice);
  const narrow = (keep: (t: CardType) => boolean): void => {
    const kept = options.filter(keep);
    if (kept.length > 0) options = kept;
  };
  if (s.last !== null && options.filter((t) => t !== s.last).length >= 2) options = options.filter((t) => t !== s.last);
  if (isDifficult(s)) {
    const g = guided(item);
    narrow((t) => g.includes(t));
  } else if (s.level >= 3) narrow((t) => PRODUCTION.includes(t));
  return options;
}

/**
 * Vrai si les règles ne laissent à cet élément déjà vu que des exercices de la famille « choix » (un mot qui
 * résiste, par exemple) : ses cartes ne comptent alors pas contre la part maximale de cette famille.
 */
export function choiceOnly(item: Item, s: ItemState, voice = true): boolean {
  return allowedFor(item, s, voice).every(isChoice);
}

/** La carte d'un exercice pour un élément. */
function exerciseCard(type: CardType, item: Item, rng: Rng): Card {
  if (type === 'truefalse') return trueFalseCard(item, rng);
  if (type === 'spell') return spellCard(item, rng);
  if (type === 'gap') return gapCard(item, rng) ?? card('order', item, rng);
  return card(type, item, rng);
}

/** Le rôle d'une carte dans la composition : ce qui décide de ce qu'on peut retirer ou changer. */
type Role = 'review' | 'scene' | 'discover' | 'first' | 'second' | 'practice' | 'speak';

/** Une carte prévue, avec son rôle. */
interface Slot {
  card: Card;
  role: Role;
}

/** Ce qu'une séance contient déjà : les sortes de chaque élément, et combien de cartes de chaque sorte. */
class Composer {
  private readonly used = new Map<string, Set<CardType>>();
  private readonly count = new Map<CardType, number>();

  constructor(private readonly rng: Rng) {}

  add(c: Card): Card {
    const set = this.used.get(c.item.id) ?? new Set<CardType>();
    set.add(c.type);
    this.used.set(c.item.id, set);
    this.count.set(c.type, (this.count.get(c.type) ?? 0) + 1);
    return c;
  }

  remove(c: Card): void {
    this.used.get(c.item.id)?.delete(c.type);
    this.count.set(c.type, (this.count.get(c.type) ?? 1) - 1);
  }

  has(itemId: string, type: CardType): boolean {
    return this.used.get(itemId)?.has(type) ?? false;
  }

  uses(t: CardType): number {
    return this.count.get(t) ?? 0;
  }

  /**
   * Choisit un exercice parmi `pool` pour l'élément : jamais une sorte qu'il a déjà dans la séance ; la sorte la
   * moins présente dans la séance, une sorte hors de la famille « choix » passant devant à égalité (`nonChoice` :
   * toujours devant) ; au hasard entre égales. null si rien n'est possible.
   */
  exercise(item: Item, pool: readonly CardType[], nonChoice = false): Card | null {
    const options = pool.filter((t) => !this.has(item.id, t));
    if (options.length === 0) return null;
    // À égalité : hors « choix » et traduire (le plus exigeant des « choix ») d'abord, puis les autres.
    const tie = (t: CardType): number => (!isChoice(t) || t === 'translate' ? 0 : 0.5);
    const rank = (t: CardType): number => (nonChoice && isChoice(t) ? 100 : 0) + this.uses(t) + tie(t);
    const best = Math.min(...options.map(rank));
    const type = pick(
      options.filter((t) => rank(t) === best),
      this.rng,
    );
    return this.add(exerciseCard(type, item, this.rng));
  }
}

/** Les règles d'un arrangement. */
interface ArrangeRules {
  /** La carte qui ouvre la leçon (la scène, sinon la première découverte) vient au plus tard à ce rang. */
  startBy: number | null;
}

/** Le nombre d'essais de l'arrangement avant d'y renoncer. */
const ARRANGE_BUDGET = 6000;

/** La carte qui ouvre la leçon dans une suite : la scène, sinon la première découverte. */
const lessonStart = (cards: Card[]): Card | undefined =>
  cards.find((c) => c.type === 'scene') ?? cards.find((c) => c.type === 'discover');

/**
 * Range les cartes (sans le jeu) : jamais deux voisines de même sorte, sauf des découvertes groupées (au plus
 * NEW_MAX) ; jamais plus de CHOICE_RUN_MAX cartes « choix » à la suite ; la scène avant les découvertes ; les cartes
 * d'un même élément dans l'ordre reçu (un exercice après sa découverte) ; la leçon ouverte au plus tard au rang
 * `startBy`. Suit l'ordre reçu autant que possible, sépare de préférence deux cartes d'un même élément, revient en
 * arrière au besoin. null si aucun arrangement n'est trouvé.
 */
function arrange(cards: Card[], rules: ArrangeRules): Card[] | null {
  let budget = ARRANGE_BUDGET;
  const start = lessonStart(cards);
  const choices = (list: Card[]): number => list.filter((c) => isChoice(c.type)).length;

  const allowedNext = (c: Card, rest: Card[], out: Card[]): boolean => {
    const before = out.at(-1);
    // L'ordre reçu entre cartes d'un même élément ; les découvertes après la scène.
    const at = rest.indexOf(c);
    if (rest.slice(0, at).some((o) => o.item.id === c.item.id)) return false;
    if (c.type === 'discover' && rest.some((o) => o.type === 'scene')) return false;
    if (start !== undefined && rules.startBy !== null && rest.includes(start) && out.length >= rules.startBy && c !== start) {
      return false;
    }
    if (before !== undefined && c.type === before.type) {
      if (c.type !== 'discover') return false;
      let run = 0;
      for (let i = out.length - 1; i >= 0 && out[i].type === 'discover'; i--) run++;
      if (run >= NEW_MAX) return false;
    }
    let run = 0;
    for (let i = out.length - 1; i >= 0 && isChoice(out[i].type); i--) run++;
    if (isChoice(c.type) && run >= CHOICE_RUN_MAX) return false;
    // Ce qui reste doit encore pouvoir se ranger.
    const left = rest.filter((o) => o !== c);
    const runAfter = isChoice(c.type) ? run + 1 : 0;
    if (choices(left) > CHOICE_RUN_MAX - runAfter + CHOICE_RUN_MAX * (left.length - choices(left))) return false;
    const m = left.length;
    const counts = new Map<CardType, number>();
    for (const o of left) if (o.type !== 'discover') counts.set(o.type, (counts.get(o.type) ?? 0) + 1);
    for (const [t, n] of counts) if (n > (t === c.type ? Math.floor(m / 2) : Math.ceil(m / 2))) return false;
    return true;
  };

  const search = (rest: Card[], out: Card[]): Card[] | null => {
    if (rest.length === 0) return out;
    if (--budget < 0) return null;
    const before = out.at(-1);
    const options = rest.filter((c) => allowedNext(c, rest, out));
    const ordered = [
      ...options.filter((c) => c.item.id !== before?.item.id),
      ...options.filter((c) => c.item.id === before?.item.id),
    ];
    for (const c of ordered) {
      const found = search(
        rest.filter((o) => o !== c),
        [...out, c],
      );
      if (found !== null) return found;
      if (budget < 0) return null;
    }
    return null;
  };
  return search(cards, []);
}

/**
 * Quand aucun arrangement ne tient : carte par carte, la première possible, sinon la première qui n'est pas de la
 * même sorte, sinon la première ; l'ordre entre cartes d'un même élément reste.
 */
function arrangeGreedy(cards: Card[]): Card[] {
  const rest = [...cards];
  const out: Card[] = [];
  while (rest.length > 0) {
    const ready = rest.filter(
      (c, i) =>
        !rest.slice(0, i).some((o) => o.item.id === c.item.id) &&
        !(c.type === 'discover' && rest.some((o) => o.type === 'scene')),
    );
    const before = out.at(-1);
    const next = ready.find((c) => c.type !== before?.type || c.type === 'discover') ?? ready[0] ?? rest[0];
    out.push(next);
    rest.splice(rest.indexOf(next), 1);
  }
  return out;
}

/**
 * Range les cartes, en retirant au besoin, une par une, des cartes que `dropOrder` désigne (la première d'abord)
 * jusqu'à trouver un arrangement ; en dernier recours l'arrangement carte par carte.
 */
function arrangeOrDrop(cards: Card[], rules: ArrangeRules, dropOrder: (cards: Card[]) => Card[]): Card[] {
  let current = cards;
  for (;;) {
    const found = arrange(current, rules);
    if (found !== null) return found;
    const victim = dropOrder(current)[0];
    if (victim === undefined) return arrangeGreedy(current);
    current = current.filter((c) => c !== victim);
  }
}

/** Le rang du jour : aujourd'hui compte une seule fois, pour que le jour reste le même toute la journée. */
function dayRank(p: Progress, today: Day | null): number {
  return p.daysVisited.filter((d) => d !== today).length + 1;
}

/** Le jeu, après toutes les cartes : ses mots viennent d'abord de la séance. */
function gameFor(p: Progress, dayCount: number, cards: Card[], rng: Rng): Card | null {
  if (cards.length === 0) return null;
  const preferred = [...new Set(cards.map((c) => c.item))];
  return gameCard(p, preferred, dayCount, rng);
}

/**
 * Range des choses par leçon, les plus récentes d'abord : les deux leçons les plus récentes, à tour de rôle selon
 * le rang du jour ; puis les autres au hasard ; une fois sur trois, une plus ancienne passe en tête.
 */
function byRecency<T>(list: T[], lessonOf: (x: T) => string, turn: number, rng: Rng): T[] {
  const ranks = [...new Set(list.map((x) => lessonRank(lessonOf(x))))].sort((a, b) => b - a).slice(0, 2);
  const recent = list.filter((x) => ranks.includes(lessonRank(lessonOf(x))));
  const rotated = recent.length > 0 ? [...recent.slice(turn % recent.length), ...recent.slice(0, turn % recent.length)] : [];
  const older = shuffle(
    list.filter((x) => !recent.includes(x)),
    rng,
  );
  if (older.length > 0 && rng() < 1 / 3) return [older[0], ...rotated, ...older.slice(1)];
  return [...rotated, ...older];
}

/** Une phrase ou une réplique possible : son identifiant, son groupe (modèle ou scène) et de quoi faire la carte. */
interface Line {
  id: string;
  group: string;
  make: () => Card;
}

/**
 * Jusqu'à `n` lignes, une par groupe d'abord, en évitant `avoid` (déjà prises) et les identifiants de `recent` tant
 * qu'une autre ligne est possible, puis en acceptant un groupe déjà pris.
 */
function pickLines(lines: Line[], n: number, avoid: Set<string>, avoidGroups: Set<string>, recent: string[]): Line[] {
  const out: Line[] = [];
  const groups = new Set<string>();
  const passes: ((l: Line) => boolean)[] = [
    (l) => !recent.includes(l.id) && !groups.has(l.group) && !avoidGroups.has(l.group),
    (l) => !recent.includes(l.id) && !groups.has(l.group),
    (l) => !groups.has(l.group),
    (l) => !recent.includes(l.id),
    () => true,
  ];
  for (const ok of passes) {
    for (const l of lines) {
      if (out.length >= n) return out;
      if (avoid.has(l.id) || out.includes(l) || !ok(l)) continue;
      out.push(l);
      groups.add(l.group);
    }
  }
  return out;
}

/** Les phrases modèles qu'on peut proposer : celles des leçons dont tous les éléments étaient vus avant la séance. */
function eligiblePatterns(p: Progress): Pattern[] {
  const known = new Set(
    allLessons()
      .filter((l) => l.items.every((item) => p.items[item.id] !== undefined))
      .map((l) => l.id),
  );
  return PATTERNS.filter((pattern) => known.has(pattern.lessonId));
}

/** Les scènes dont on peut tirer répondre : écoutées, d'une leçon faite, avec au moins une réplique possible. */
function eligibleScenes(p: Progress): Dialogue[] {
  return DIALOGUES.filter(
    (d) => p.scenesHeard.includes(d.id) && p.lessonsDone.includes(d.afterLesson) && replyTurns(d).length > 0,
  );
}

/**
 * Comprendre, fabriquer et répondre : jusqu'à PRACTICE_MAX cartes de chaque, sur des phrases différentes, tirées
 * des leçons apprises (les plus récentes d'abord) et des scènes écoutées des leçons faites, en évitant les phrases
 * et répliques jouées récemment. Avec un seul modèle possible : au plus une carte comprendre et une fabriquer.
 * Sans voix anglaise, pas de carte comprendre.
 */
function practiceCards(
  p: Progress,
  dayCount: number,
  rng: Rng,
  voice: boolean,
): { hear: Card[]; build: Card[]; reply: Card[] } {
  const patterns = byRecency(eligiblePatterns(p), (x) => x.lessonId, dayCount, rng);
  const perKind = patterns.length >= 2 ? PRACTICE_MAX : 1;
  const sentences = (ok: (pt: Pattern, i: number) => boolean, make: (pt: Pattern, i: number) => Card): Line[] =>
    patterns.flatMap((pt) =>
      shuffle(
        pt.fillers.map((_, i) => i),
        rng,
      )
        .filter((i) => ok(pt, i))
        .map((i) => ({ id: `${pt.id}#${i}`, group: pt.id, make: () => make(pt, i) })),
    );
  const hearLines = pickLines(
    sentences(
      (pt) => voice && canHear(pt),
      (pt, i) => hearCardAt(pt, i, rng),
    ),
    perKind,
    new Set(),
    new Set(),
    p.recent,
  );
  const buildLines = pickLines(
    sentences(
      (pt, i) => canBuildAt(pt, i),
      (pt, i) => buildCardAt(pt, i, rng),
    ),
    perKind,
    new Set(hearLines.map((l) => l.id)),
    new Set(hearLines.map((l) => l.group)),
    p.recent,
  );
  const scenes = byRecency(eligibleScenes(p), (d) => d.afterLesson, dayCount, rng);
  const replyLines = pickLines(
    scenes.flatMap((d) =>
      shuffle(replyTurns(d), rng).map((turn) => ({
        id: `${d.id}#${turn}`,
        group: d.id,
        make: () => replyCard(d, turn, rng),
      })),
    ),
    PRACTICE_MAX,
    new Set(),
    new Set(),
    p.recent,
  );
  return {
    hear: hearLines.map((l) => l.make()),
    build: buildLines.map((l) => l.make()),
    reply: replyLines.map((l) => l.make()),
  };
}

/** Au plus MAX_SPEAK cartes dire, sur les éléments donnés dans l'ordre, si le réglage le permet. */
function speakCards(p: Progress, items: Item[], rng: Rng): Card[] {
  if (!p.settings.speakCards) return [];
  return [...new Set(items)].slice(0, MAX_SPEAK).map((item) => card('speak', item, rng));
}

/** Les exercices d'une suite de cartes : tout sauf découvrir, la scène et les jeux. */
const exercisesOf = (cards: Card[]): Card[] =>
  cards.filter((c) => c.type !== 'discover' && c.type !== 'scene' && !GAMES.includes(c.type));

/**
 * Vrai si la part de la famille « choix » est trop grande : dans une séance d'au moins CHOICE_SHARE_FROM
 * exercices, plus de CHOICE_SHARE_MAX des exercices, et plus que les cartes que les règles obligent (`forced`).
 */
function tooManyChoices(slots: Slot[], forced: (s: Slot) => boolean): boolean {
  const ex = slots.filter((s) => s.role !== 'scene' && s.role !== 'discover');
  if (ex.length < CHOICE_SHARE_FROM) return false;
  const choice = ex.filter((s) => isChoice(s.card.type));
  return choice.length > Math.max(CHOICE_SHARE_MAX * ex.length, choice.filter(forced).length);
}

/**
 * Remet de la variété dans les cartes prévues tant que la famille « choix » prend trop de place : retire d'abord
 * un second exercice « choix » ; remet une carte comprendre, fabriquer ou répondre écartée par la borne s'il y a de
 * la place ; change la carte « choix » d'un élément qui a une autre sorte possible.
 */
function rebalance(
  slots: Slot[],
  spare: Slot[],
  room: (slots: Slot[]) => boolean,
  p: Progress,
  comp: Composer,
  forced: (s: Slot) => boolean,
  voice: boolean,
): Slot[] {
  let out = slots;
  for (let guard = 0; guard < 60 && tooManyChoices(out, forced); guard++) {
    const second = [...out].reverse().find((s) => s.role === 'second' && isChoice(s.card.type) && !forced(s));
    const refill = (): void => {
      const back = spare.shift()!;
      comp.add(back.card);
      out = [...out, back];
    };
    if (second) {
      comp.remove(second.card);
      out = out.filter((s) => s !== second);
      if (spare.length > 0 && room(out)) refill();
      continue;
    }
    if (spare.length > 0 && room(out)) {
      refill();
      continue;
    }
    // La carte changée : celle de la sorte « choix » la plus présente, traduire en dernier (le plus exigeant).
    const movable = out.filter((s) => (s.role === 'review' || s.role === 'second') && isChoice(s.card.type) && !forced(s));
    const weight = (s: Slot): number => comp.uses(s.card.type) - (s.card.type === 'translate' ? 0.5 : 0);
    const target = movable.sort((a, b) => weight(b) - weight(a))[0];
    if (!target) break;
    const state = p.items[target.card.item.id];
    const pool = allowedFor(target.card.item, state, voice).filter((t) => !isChoice(t));
    comp.remove(target.card);
    const changed = comp.exercise(target.card.item, pool);
    if (changed === null) {
      comp.add(target.card);
      break;
    }
    out = out.map((s) => (s === target ? { ...s, card: changed } : s));
  }
  return out;
}

/** Les cartes à retirer d'abord quand aucun arrangement ne tient : des cartes « choix » qu'on peut perdre. */
function dropOrderFor(slots: Slot[], keepReviews: number): (cards: Card[]) => Card[] {
  const roleOf = new Map(slots.map((s) => [s.card, s.role]));
  return (cards) => {
    const choice = cards.filter((c) => isChoice(c.type)).reverse();
    const reviews = cards.filter((c) => roleOf.get(c) === 'review').length;
    return [
      ...choice.filter((c) => roleOf.get(c) === 'second'),
      ...(reviews > keepReviews ? choice.filter((c) => roleOf.get(c) === 'review') : []),
    ];
  };
}

/** L'ordre de départ : les cartes d'avant la leçon, la leçon, puis le reste mêlé, les cartes dire réparties. */
function initialOrder(pre: Card[], lesson: Card[], mixed: Card[], speak: Card[]): Card[] {
  const rest = [...mixed];
  // Une carte dire au milieu du reste, l'autre plus loin : jamais les deux collées à la fin.
  speak.forEach((s, k) => {
    const at = Math.min(rest.length, Math.floor((rest.length * (k + 2)) / (speak.length + 2)) + k);
    rest.splice(at, 0, s);
  });
  return [...pre, ...lesson, ...rest];
}


/** Le premier exercice d'une nouveauté : guidé, écouter seulement avec la voix anglaise. */
const firstNew = (voice: boolean): CardType[] => FIRST_NEW.filter((t) => voice || !NEEDS_VOICE.includes(t));

/** Le second exercice d'une nouveauté le jour de sa découverte : ni traduire ni épeler ; pour une phrase, l'écrire. */
function secondNew(item: Item, voice: boolean): CardType[] {
  if (item.kind === 'phrase') return [...(canGap(item) ? ['gap' as const] : []), 'order'];
  return firstNew(voice);
}

/** Une séance du jour composée, avec ce qu'il faut pour l'annoncer. */
interface Daily {
  plan: SessionPlan;
  reviews: number;
  fresh: number;
  scene: boolean;
  game: boolean;
}

/**
 * La séance du jour.
 * Rattrapage : selon les mots dus avant la séance (CATCH_UP), 6 à 12 révisions et 4 à 0 nouveautés (au plus 2 dès
 * DIFFICULT_SLOWDOWN mots qui résistent ; aucune nouveauté, ni scène, au-delà de 45 mots dus).
 * Contenu : les révisions (ceux qui résistent d'abord, puis les plus anciennes) ; la leçon en cours (sa scène si
 * elle n'est pas écoutée, les nouveautés groupées puis un premier exercice guidé chacune, un second exercice pour
 * les nouveautés et pour les éléments de la leçon déjà vus et pas encore dus) ; jusqu'à 2 cartes comprendre,
 * 2 fabriquer, 2 répondre ; au plus 2 cartes dire ; le jeu.
 * Borne : au plus DAILY_CAP cartes hors jeu ; on retire d'abord les seconds exercices, puis comprendre, fabriquer et
 * répondre jusqu'à une de chaque, puis une carte dire, puis des nouveautés (jamais sous 2), puis l'autre carte
 * dire, puis des révisions (jamais sous 4).
 * Variété : la famille « choix » au plus CHOICE_SHARE_MAX des exercices quand d'autres sortes sont possibles.
 * Ordre : au plus WARMUP_FIRST révisions, puis la leçon ; le reste mêlé, les cartes dire réparties ; jamais deux
 * cartes de même sorte à la suite (hors découvertes groupées), jamais plus de 2 cartes « choix » à la suite ; le jeu
 * en dernier.
 * Programme fini et rien à revoir : révision libre non notée de 6 éléments appris tirés au hasard.
 * `voice` faux : la même chose sans écouter, épeler ni comprendre à l'oreille.
 */
function composeDaily(p: Progress, today: Day, rng: Rng, voice: boolean): Daily {
  let lesson = currentLesson(p);
  const quota = dailyQuota(p, today);
  const due = reviewOrder(p, today);
  let kind: SessionKind = 'daily';
  let reviewItems = due.slice(0, quota.reviews);
  if (lesson === null && due.length === 0) {
    const learned = learnedByDue(p);
    if (learned.length > 0) {
      kind = 'review';
      reviewItems = shuffle(learned, rng).slice(0, CATCH_UP[0].reviews);
    } else {
      // Rien d'appris mais toutes les leçons marquées faites (progression réparée) : ne jamais rendre une séance vide.
      lesson = firstUnseenLesson(p);
      if (lesson === null) {
        return { plan: { kind: 'review', scored: false, lessonId: null, cards: [] }, reviews: 0, fresh: 0, scene: false, game: false };
      }
    }
  }

  const comp = new Composer(rng);
  const dayCount = dayRank(p, today);
  const slot =
    (role: Role) =>
    (c: Card | null): Slot[] =>
      c === null ? [] : [{ card: c, role }];
  // Les éléments qui n'ont que des « choix » choisissent les premiers (traduire leur revient d'abord) ; les autres
  // prennent ensuite une sorte écrite. Les cartes gardent l'ordre des révisions.
  const onlyChoice = (item: Item): boolean => choiceOnly(item, p.items[item.id], voice);
  const picked = new Map<string, Card | null>();
  for (const item of [...reviewItems.filter(onlyChoice), ...reviewItems.filter((i) => !onlyChoice(i))]) {
    picked.set(item.id, comp.exercise(item, allowedFor(item, p.items[item.id], voice)));
  }
  let reviews = reviewItems.flatMap((item) => slot('review')(picked.get(item.id) ?? null));

  let fresh = lesson ? lesson.items.filter((item) => p.items[item.id] === undefined).slice(0, quota.fresh) : [];
  const scene = lesson && fresh.length > 0 ? sceneOf(lesson.id) : undefined;
  const sceneSlots = scene && !p.scenesHeard.includes(scene.id) ? slot('scene')(comp.add(sceneCard(scene))) : [];
  let discover = fresh.flatMap((item) => slot('discover')(comp.add(card('discover', item, rng))));
  let first = fresh.flatMap((item) => slot('first')(comp.exercise(item, firstNew(voice))));
  const reviewIds = new Set(reviewItems.map((item) => item.id));
  // Les éléments de la leçon déjà vus et pas encore dus (les dus attendent leur tour de révision).
  const seenInLesson = (lesson?.items ?? []).filter(
    (item) => p.items[item.id] !== undefined && !reviewIds.has(item.id) && !isDue(p.items[item.id], today),
  );
  let second = [
    ...fresh.flatMap((item) => slot('second')(comp.exercise(item, secondNew(item, voice)))),
    ...seenInLesson.flatMap((item) => slot('second')(comp.exercise(item, allowedFor(item, p.items[item.id], voice), true))),
  ];
  const practice = practiceCards(p, dayCount, rng, voice);
  let hbr: Slot[] = [...practice.hear, ...practice.build, ...practice.reply].map((c) => ({ card: comp.add(c), role: 'practice' }));
  let speak: Slot[] = speakCards(p, [...fresh, ...reviewItems], rng).map((c) => ({ card: c, role: 'speak' }));

  const all = (): Slot[] => [...reviews, ...sceneSlots, ...discover, ...first, ...second, ...hbr, ...speak];
  const over = (): boolean => all().length > DAILY_CAP;
  const spare: Slot[] = [];
  const drop = (list: Slot[], victim: Slot): Slot[] => {
    comp.remove(victim.card);
    return list.filter((s) => s !== victim);
  };
  // La borne, dans l'ordre annoncé.
  while (over() && second.length > 0) {
    const victim = [...second].reverse().find((s) => isChoice(s.card.type)) ?? second[second.length - 1];
    second = drop(second, victim);
  }
  while (over()) {
    const byType = new Map<CardType, Slot[]>();
    for (const s of hbr) byType.set(s.card.type, [...(byType.get(s.card.type) ?? []), s]);
    const biggest = [...byType.values()].sort((a, b) => b.length - a.length)[0];
    if (biggest === undefined || biggest.length <= 1) break;
    const victim = biggest[biggest.length - 1];
    hbr = drop(hbr, victim);
    spare.push(victim);
  }
  if (over() && speak.length > 1) speak = speak.slice(0, 1);
  while (over() && fresh.length > 2) {
    const gone = fresh[fresh.length - 1];
    fresh = fresh.slice(0, -1);
    const keep = (s: Slot): boolean => s.card.item.id !== gone.id;
    for (const s of [...discover, ...first, ...second].filter((x) => !keep(x))) comp.remove(s.card);
    discover = discover.filter(keep);
    first = first.filter(keep);
    second = second.filter(keep);
    speak = speak.filter(keep);
  }
  if (over()) speak = [];
  while (over() && reviews.length > 4) reviews = drop(reviews, reviews[reviews.length - 1]);
  while (over() && hbr.length > 0) hbr = drop(hbr, hbr[hbr.length - 1]);
  // De la place rendue par une nouveauté retirée : une carte comprendre, fabriquer ou répondre revient.
  while (spare.length > 0 && all().length < DAILY_CAP) {
    const back = spare.shift()!;
    comp.add(back.card);
    hbr = [...hbr, back];
  }

  const forced = (s: Slot): boolean => {
    if (s.role === 'first') return true;
    const state = p.items[s.card.item.id];
    return (s.role === 'review' || s.role === 'second') && state !== undefined && choiceOnly(s.card.item, state, voice);
  };
  const balanced = rebalance(all(), spare, (slots) => slots.length < DAILY_CAP, p, comp, forced, voice);
  const role = (r: Role): Card[] => balanced.filter((s) => s.role === r).map((s) => s.card);

  const reviewCards = role('review');
  const order = initialOrder(
    reviewCards.slice(0, WARMUP_FIRST),
    [...role('scene'), ...role('discover'), ...role('first')],
    shuffle([...reviewCards.slice(WARMUP_FIRST), ...role('second'), ...role('practice')], rng),
    role('speak'),
  );
  const hasLesson = role('discover').length > 0;
  const arranged = arrangeOrDrop(order, { startBy: hasLesson ? WARMUP_FIRST : null }, dropOrderFor(balanced, 4));
  const game = gameFor(p, dayCount, arranged, rng);
  const freshCount = arranged.filter((c) => c.type === 'discover').length;
  return {
    plan: {
      kind,
      scored: kind === 'daily',
      lessonId: freshCount > 0 && lesson ? lesson.id : null,
      cards: game ? [...arranged, game] : arranged,
    },
    reviews: arranged.filter((c) => reviewCards.includes(c)).length,
    fresh: freshCount,
    scene: arranged.some((c) => c.type === 'scene'),
    game: game !== null,
  };
}

/** La séance du jour, ou la révision libre quand le programme est fini ; avec sa version sans voix anglaise. */
export function planDaily(p: Progress, today: Day, rng: Rng): SessionPlan {
  const plan = composeDaily(p, today, rng, true).plan;
  return { ...plan, voiceless: composeDaily(p, today, rng, false).plan.cards };
}

/** Ce que la séance du jour contiendra, en nombre d'éléments (pas de cartes). */
export interface DailyPreview {
  kind: 'daily' | 'review';
  /** Le nombre de nouveautés. */
  fresh: number;
  /** Le nombre de mots à revoir. */
  review: number;
  /** Vrai si la séance commence la leçon par l'écoute de sa scène. */
  scene: boolean;
  /** Vrai si la séance finit par un jeu. */
  game: boolean;
  lesson: Lesson | null;
  /** Rang de la leçon en cours à partir de 1 ; 0 si le programme est fini. */
  lessonIndex: number;
  lessonCount: number;
  lessonSeen: number;
  lessonSize: number;
}

/** Un tirage fixe : l'annonce ne dépend pas du hasard, seulement de la progression. */
function fixedRng(): Rng {
  let a = 1;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a - 1) / 2147483646;
  };
}

/** L'annonce de la séance du jour : les mêmes nombres que la séance que planDaily compose. */
export function previewDaily(p: Progress, today: Day): DailyPreview {
  const d = composeDaily(p, today, fixedRng(), true);
  const lessons = allLessons();
  const lesson = currentLesson(p);
  return {
    kind: d.plan.kind === 'review' ? 'review' : 'daily',
    fresh: d.fresh,
    review: d.reviews,
    scene: d.scene,
    game: d.game,
    lesson,
    lessonIndex: lesson ? lessons.indexOf(lesson) + 1 : 0,
    lessonCount: lessons.length,
    lessonSeen: lesson ? lesson.items.filter((item) => p.items[item.id] !== undefined).length : 0,
    lessonSize: lesson ? lesson.items.length : 0,
  };
}

/**
 * Sans voix anglaise : la version `voiceless` que le planificateur a composée avec les mêmes règles. Pour un plan
 * qui n'en a pas (fait à la main) : écouter devient reconnaître, épeler traduire, comprendre fabriquer la même
 * phrase, retirée si son élément a déjà une carte de cette sorte ; puis la séance est rangée avec les mêmes règles
 * (jamais deux de même sorte, jamais plus de 2 « choix » à la suite), en retirant au besoin des cartes « choix »
 * venues d'un remplacement. La scène et répondre restent : leur texte est affiché.
 */
export function withoutListen(plan: SessionPlan, rng: Rng): SessionPlan {
  const { voiceless, ...rest } = plan;
  if (voiceless !== undefined) return { ...rest, cards: voiceless };
  const present = new Set(plan.cards.map((c) => `${c.type}:${c.item.id}`));
  const cards: Card[] = [];
  const replaced = new Set<Card>();
  for (const c of plan.cards) {
    if (!NEEDS_VOICE.includes(c.type)) {
      cards.push(c);
      continue;
    }
    const w = writtenVersion(c, rng);
    if (w === null) continue;
    const key = `${w.type}:${w.item.id}`;
    if (present.has(key)) continue;
    present.add(key);
    cards.push(w);
    replaced.add(w);
  }
  if (replaced.size === 0 && cards.length === plan.cards.length) return rest;
  const games = cards.filter((c) => GAMES.includes(c.type));
  const others = cards.filter((c) => !GAMES.includes(c.type));
  const start = lessonStart(plan.cards);
  const drops = (list: Card[]): Card[] => list.filter((c) => replaced.has(c) && isChoice(c.type)).reverse();
  return { ...rest, cards: [...arrangeOrDrop(others, { startBy: start ? plan.cards.indexOf(start) : null }, drops), ...games] };
}

/** La version écrite d'une carte d'écoute ; null si elle ne peut pas être fabriquée. */
function writtenVersion(c: Card, rng: Rng): Card | null {
  if (c.type === 'listen') return { ...c, type: 'recognize' };
  if (c.type === 'spell') return card('translate', c.item, rng);
  const [patternId, rank] = c.item.id.split('#');
  const pattern = PATTERNS.find((x) => x.id === patternId);
  if (pattern === undefined || !canBuildAt(pattern, Number(rank))) return null;
  return buildCardAt(pattern, Number(rank), rng);
}

/**
 * Une leçon entière d'un coup : sa scène si elle a encore un élément pas vu et que la scène n'est pas écoutée ; ses
 * éléments par groupes de NEW_MAX, chaque groupe de découvertes suivi d'un premier exercice guidé pour chacun ; puis
 * un second exercice pour chacun, comprendre, fabriquer, répondre (jusqu'à 2 de chaque), les cartes dire et le jeu,
 * avec les mêmes règles de variété que la séance du jour, sans borne. Une leçon déjà faite se refait sans la scène,
 * non notée. `today` donne le rang du jour (jeu et phrases à tour de rôle) ; sans lui, le jour après le dernier venu.
 */
export function planLesson(p: Progress, lessonId: string, rng: Rng, today: Day | null = null): SessionPlan {
  const lesson = allLessons().find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`Leçon inconnue : ${lessonId}`);
  const done = p.lessonsDone.includes(lessonId);
  if (!done && currentLesson(p)?.id !== lessonId) {
    throw new Error(`Leçon pas encore ouverte : ${lessonId}`);
  }
  const plan: SessionPlan = { kind: 'lesson', scored: !done, lessonId, cards: composeLesson(p, lesson, rng, today, true) };
  return { ...plan, voiceless: composeLesson(p, lesson, rng, today, false) };
}

function composeLesson(p: Progress, lesson: Lesson, rng: Rng, today: Day | null, voice: boolean): Card[] {
  const comp = new Composer(rng);
  const state = (item: Item): ItemState | undefined => p.items[item.id];
  const scene = sceneOf(lesson.id);
  const unseen = lesson.items.some((item) => state(item) === undefined);
  const slots: Slot[] = scene && unseen && !p.scenesHeard.includes(scene.id) ? [{ card: comp.add(sceneCard(scene)), role: 'scene' }] : [];
  const lessonPart: Card[] = slots.map((s) => s.card);
  for (let i = 0; i < lesson.items.length; i += NEW_MAX) {
    const group = lesson.items.slice(i, i + NEW_MAX);
    const discover = group.map((item) => comp.add(card('discover', item, rng)));
    // Un élément déjà vu reçoit un exercice guidé que ses règles permettent, sinon un autre qu'elles permettent.
    const firsts = group.flatMap((item) => {
      const s = state(item);
      if (s === undefined) return comp.exercise(item, firstNew(voice)) ?? [];
      const allowed = allowedFor(item, s, voice);
      const guidedOnes = allowed.filter((t) => FIRST_NEW.includes(t));
      return comp.exercise(item, guidedOnes.length > 0 ? guidedOnes : allowed) ?? [];
    });
    slots.push(...discover.map((c): Slot => ({ card: c, role: 'discover' })), ...firsts.map((c): Slot => ({ card: c, role: 'first' })));
    lessonPart.push(...discover, ...firsts);
  }
  const second = lesson.items.flatMap((item): Slot[] => {
    const s = state(item);
    const c = comp.exercise(item, s ? allowedFor(item, s, voice) : secondNew(item, voice), s !== undefined);
    return c === null ? [] : [{ card: c, role: 'second' }];
  });
  const dayCount = dayRank(p, today);
  const practice = practiceCards(p, dayCount, rng, voice);
  const hbr = [...practice.hear, ...practice.build, ...practice.reply].map((c): Slot => ({ card: comp.add(c), role: 'practice' }));
  const speak = speakCards(p, lesson.items, rng).map((c): Slot => ({ card: c, role: 'speak' }));
  const forced = (sl: Slot): boolean => {
    const s = state(sl.card.item);
    if (sl.role === 'first' && s === undefined) return true;
    return s !== undefined && choiceOnly(sl.card.item, s, voice);
  };
  const balanced = rebalance([...slots, ...second, ...hbr, ...speak], [], () => false, p, comp, forced, voice);
  const kept = new Set(balanced.map((s) => s.card));
  const roleCards = (r: Role): Card[] => balanced.filter((s) => s.role === r).map((s) => s.card);
  const order = initialOrder(
    [],
    lessonPart.filter((c) => kept.has(c)),
    shuffle([...roleCards('second'), ...roleCards('practice')], rng),
    roleCards('speak'),
  );
  const arranged = arrangeOrDrop(order, { startBy: 0 }, dropOrderFor(balanced, Infinity));
  const game = gameFor(p, dayCount, arranged, rng);
  return game ? [...arranged, game] : arranged;
}

/**
 * Revoir les mots qui résistent : au plus DIFFICULT_MAX éléments qui ont résisté (ceux qui ont le plus d'erreurs
 * d'abord, puis l'ordre du programme), un exercice guidé puis un exercice d'une autre sorte chacun (écrire de
 * préférence), rangés comme une séance du jour. Une séance en plus (`extra`), notée, sans jeu ; vide s'il n'y a
 * aucun mot qui résiste.
 */
export function planDifficult(p: Progress, rng: Rng): SessionPlan {
  const items = allLessons()
    .flatMap((l) => l.items)
    .filter((item) => p.items[item.id] !== undefined && isDifficult(p.items[item.id]))
    .map((item, order) => ({ item, order, misses: p.items[item.id].misses }))
    .sort((a, b) => b.misses - a.misses || a.order - b.order)
    .slice(0, DIFFICULT_MAX)
    .map((x) => x.item);
  const plan: SessionPlan = { kind: 'extra', scored: true, lessonId: null, cards: composeDifficult(p, items, rng, true) };
  return items.length === 0 ? plan : { ...plan, voiceless: composeDifficult(p, items, rng, false) };
}

function composeDifficult(p: Progress, items: Item[], rng: Rng, voice: boolean): Card[] {
  const comp = new Composer(rng);
  const notLast = (item: Item, pool: CardType[]): CardType[] => {
    const kept = pool.filter((t) => t !== p.items[item.id].last);
    return kept.length > 0 ? kept : pool;
  };
  const guidedOf = (item: Item): CardType[] => guided(item).filter((t) => voice || !NEEDS_VOICE.includes(t));
  const guidedCards = items.flatMap((item) => comp.exercise(item, notLast(item, guidedOf(item))) ?? []);
  const other = items.flatMap((item) => {
    const g = guidedOf(item);
    return comp.exercise(item, notLast(item, candidates(item, voice).filter((t) => !g.includes(t) && !GUIDED_ALL.includes(t))), true) ?? [];
  });
  const drops = (cards: Card[]): Card[] => cards.filter((c) => other.includes(c) && isChoice(c.type)).reverse();
  return arrangeOrDrop([...guidedCards, ...other], { startBy: null }, drops);
}

/** Toutes les sortes guidées : jamais le second exercice d'un mot qui résiste. */
const GUIDED_ALL: readonly CardType[] = ['recognize', 'truefalse', 'listen', 'gap'];
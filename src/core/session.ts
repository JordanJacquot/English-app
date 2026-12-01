import type { Item, Lesson } from '../content/types';
import { allLessons } from '../content';
import { PATTERNS } from '../content/patterns';
import type { Pattern } from '../content/patterns/types';
import { DIALOGUES, sceneOf } from '../content/dialogues';
import type { Day } from './dates';
import type { Progress } from './progress';
import { isDue, type ItemState } from './srs';
import { pickChoices, shuffle, type Rng } from './choices';
import {
  buildCardAt,
  canSpell,
  gameCard,
  gapCard,
  hearCard,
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
export type SessionKind = 'daily' | 'lesson' | 'review';
export interface SessionPlan {
  kind: SessionKind;
  scored: boolean;
  lessonId: string | null;
  cards: Card[];
}

/**
 * Échauffement : au plus WARMUP_MAX mots à revoir ; au plus NEW_MAX nouveautés par séance du jour ; au plus
 * DAILY_CAP cartes dans une séance du jour, jeu non compris ; au plus MAX_SPEAK cartes dire.
 */
export const WARMUP_MAX = 6,
  NEW_MAX = 4,
  DAILY_CAP = 24,
  MAX_SPEAK = 2;

/** Au plus DIFFICULT_MAX mots dans la séance « revoir les mots qui résistent ». */
const DIFFICULT_MAX = 10;

/** Les exercices guidés : ceux d'un mot qui résiste. */
const GUIDED: readonly CardType[] = ['recognize', 'truefalse'];
/** Le premier exercice d'une nouveauté, le jour où elle est découverte. */
const FIRST: readonly CardType[] = ['recognize', 'truefalse', 'listen'];
/** Les exercices de production : ceux d'un mot de niveau 3 ou plus. */
const PRODUCTION: readonly CardType[] = ['translate', 'spell', 'order'];
/** Les cartes qui ne bougent pas quand on mélange une séance : découvrir, la scène et les jeux. */
const FIXED: readonly CardType[] = ['discover', 'scene', 'match', 'memory'];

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

/** Les mots à revoir de l'échauffement : ceux qui résistent d'abord, puis les plus anciens, puis l'ordre du programme. */
function warmupItems(p: Progress, today: Day): Item[] {
  const due = dueItems(p, today);
  const hard = due.filter((item) => isDifficult(p.items[item.id]));
  return [...hard, ...due.filter((item) => !hard.includes(item))];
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

/**
 * Les exercices possibles pour un élément. Un mot : reconnaître, vrai ou faux, écouter, traduire, et épeler s'il a
 * déjà été vu une fois. Une phrase : reconnaître, vrai ou faux, écouter, mot manquant si possible, remettre dans
 * l'ordre, traduire.
 */
function candidates(item: Item, seen: boolean): CardType[] {
  if (item.kind === 'word') {
    return ['recognize', 'truefalse', 'listen', 'translate', ...(seen && canSpell(item) ? ['spell' as const] : [])];
  }
  return ['recognize', 'truefalse', 'listen', ...(canGap(item) ? ['gap' as const] : []), 'order', 'translate'];
}

/** Le second exercice d'une nouveauté le jour de sa découverte : pas d'épeler ; pour une phrase, de quoi l'écrire. */
function secondCandidates(item: Item, seen: boolean): CardType[] {
  if (item.kind === 'phrase') return [...(canGap(item) ? ['gap' as const] : []), 'order', 'translate'];
  return candidates(item, seen);
}

/** La carte d'un exercice pour un élément. */
function exerciseCard(type: CardType, item: Item, rng: Rng): Card {
  if (type === 'truefalse') return trueFalseCard(item, rng);
  if (type === 'spell') return spellCard(item, rng);
  if (type === 'gap') return gapCard(item, rng) ?? card('order', item, rng);
  return card(type, item, rng);
}

/** Ce qu'une séance contient déjà : les sortes de chaque élément, et combien de cartes de chaque sorte. */
class Composer {
  private readonly used = new Map<string, Set<CardType>>();
  private readonly count = new Map<CardType, number>();

  constructor(
    private readonly p: Progress,
    private readonly rng: Rng,
  ) {}

  add(c: Card): Card {
    const set = this.used.get(c.item.id) ?? new Set<CardType>();
    set.add(c.type);
    this.used.set(c.item.id, set);
    this.count.set(c.type, (this.count.get(c.type) ?? 0) + 1);
    return c;
  }

  has(itemId: string, type: CardType): boolean {
    return this.used.get(itemId)?.has(type) ?? false;
  }

  /**
   * Choisit un exercice parmi `pool` pour l'élément : jamais une sorte qu'il a déjà dans la séance ; son dernier
   * exercice écarté s'il reste un autre choix ; guidé s'il résiste, de production à partir du niveau 3, quand c'est
   * possible ; puis une sorte absente de la séance, sinon la moins présente, au hasard entre égales. null si rien.
   */
  exercise(item: Item, pool: readonly CardType[]): Card | null {
    const s: ItemState | undefined = this.p.items[item.id];
    let options = pool.filter((t) => !this.has(item.id, t));
    if (options.length === 0) return null;
    const narrow = (keep: (t: CardType) => boolean): void => {
      const kept = options.filter(keep);
      if (kept.length > 0) options = kept;
    };
    if (s?.last) narrow((t) => t !== s.last);
    if (s && isDifficult(s)) narrow((t) => GUIDED.includes(t));
    else if (s && s.level >= 3) narrow((t) => PRODUCTION.includes(t));
    const uses = (t: CardType): number => this.count.get(t) ?? 0;
    const least = Math.min(...options.map(uses));
    const type = pick(
      options.filter((t) => uses(t) === least),
      this.rng,
    );
    return this.add(exerciseCard(type, item, this.rng));
  }
}

/**
 * Vrai si la carte `c` peut venir maintenant : après elle, il reste `rest` (sans elle) à placer derrière une carte
 * de sa sorte. Possible seulement si aucune sorte n'occupe plus d'une place sur deux.
 */
function feasibleAfter(c: Card, rest: Card[]): boolean {
  const m = rest.length;
  const counts = new Map<CardType, number>();
  for (const o of rest) counts.set(o.type, (counts.get(o.type) ?? 0) + 1);
  for (const [t, n] of counts) {
    if (n > (t === c.type ? Math.floor(m / 2) : Math.ceil(m / 2))) return false;
  }
  return true;
}

/**
 * Réarrange une suite de cartes pour que deux cartes voisines ne soient jamais de la même sorte (quand c'est
 * possible ; sinon le moins de répétitions possible), en gardant autant que possible l'ordre reçu. Deux cartes d'un
 * même élément gardent leur ordre, et se suivent le moins possible. `prev` : la carte placée juste avant.
 */
function arrange(cards: Card[], prev: Card | null): Card[] {
  return arrangePerfect(cards, prev) ?? arrangeGreedy(cards, prev);
}

/** Les cartes de `rest` qui peuvent venir maintenant : celles qu'aucune carte d'avant du même élément n'attend. */
const readyIn = (rest: Card[]): Card[] => rest.filter((c, i) => !rest.slice(0, i).some((o) => o.item.id === c.item.id));

/** Le nombre d'essais de l'arrangement parfait avant d'y renoncer. */
const ARRANGE_BUDGET = 4000;

/**
 * Un arrangement sans deux voisines de même sorte, trouvé en essayant les cartes dans l'ordre reçu (celles d'un
 * autre élément que la précédente d'abord) et en revenant en arrière au besoin ; null s'il n'y en a pas, ou si la
 * recherche dure trop.
 */
function arrangePerfect(cards: Card[], prev: Card | null): Card[] | null {
  let budget = ARRANGE_BUDGET;
  const search = (rest: Card[], before: Card | null): Card[] | null => {
    if (rest.length === 0) return [];
    if (--budget < 0) return null;
    const options = readyIn(rest).filter(
      (c) => c.type !== before?.type && feasibleAfter(c, rest.filter((o) => o !== c)),
    );
    const ordered = [
      ...options.filter((c) => c.item.id !== before?.item.id),
      ...options.filter((c) => c.item.id === before?.item.id),
    ];
    for (const c of ordered) {
      const tail = search(
        rest.filter((o) => o !== c),
        c,
      );
      if (tail !== null) return [c, ...tail];
      if (budget < 0) return null;
    }
    return null;
  };
  return search(cards, prev);
}

/** Quand l'arrangement parfait est impossible : carte par carte, le moins de répétitions possible. */
function arrangeGreedy(cards: Card[], prev: Card | null): Card[] {
  const rest = [...cards];
  const out: Card[] = [];
  let before = prev;
  while (rest.length > 0) {
    const ready = readyIn(rest);
    const others = (c: Card): Card[] => rest.filter((o) => o !== c);
    const differs = (c: Card): boolean => c.type !== before?.type;
    const tiers: ((c: Card) => boolean)[] = [
      (c) => differs(c) && c.item.id !== before?.item.id && feasibleAfter(c, others(c)),
      (c) => differs(c) && feasibleAfter(c, others(c)),
      differs,
      () => true,
    ];
    let chosen: Card | undefined;
    for (const ok of tiers) {
      chosen = ready.find(ok);
      if (chosen) break;
    }
    const next = chosen ?? rest[0];
    out.push(next);
    rest.splice(rest.indexOf(next), 1);
    before = next;
  }
  return out;
}

/**
 * Réarrange chaque morceau de la séance situé entre deux cartes fixes (découvrir, scène, jeu) : ces cartes restent
 * à leur place, les exercices d'un élément découvert restent après sa carte découvrir.
 */
function arrangeAll(cards: Card[]): Card[] {
  const out: Card[] = [];
  let segment: Card[] = [];
  const flush = (): void => {
    out.push(...arrange(segment, out.at(-1) ?? null));
    segment = [];
  };
  for (const c of cards) {
    if (FIXED.includes(c.type)) {
      flush();
      out.push(c);
    } else segment.push(c);
  }
  flush();
  return out;
}

/** Le rang du jour : aujourd'hui compte une seule fois, pour que le jour reste le même toute la journée. */
function dayRank(p: Progress, today: Day | null): number {
  return p.daysVisited.filter((d) => d !== today).length + 1;
}

/** Le jeu du jour, après toutes les cartes : ses mots viennent d'abord de la séance. */
function gameFor(p: Progress, dayCount: number, cards: Card[], rng: Rng): Card | null {
  if (cards.length === 0) return null;
  const preferred = [...new Set(cards.map((c) => c.item))];
  return gameCard(p, preferred, dayCount, rng);
}

/**
 * Les choses dont la séance peut tirer comprendre, fabriquer ou répondre, de la plus récente à la plus ancienne :
 * `recent`, celles des deux leçons les plus récentes ; `older`, les autres.
 */
function byRecency<T>(list: T[], lessonOf: (x: T) => string): { recent: T[]; older: T[] } {
  const ranks = [...new Set(list.map((x) => lessonRank(lessonOf(x))))].sort((a, b) => b - a).slice(0, 2);
  const recent = list.filter((x) => ranks.includes(lessonRank(lessonOf(x))));
  return { recent, older: list.filter((x) => !recent.includes(x)) };
}

/**
 * Un tirage qui préfère le plus récent : une fois sur trois une chose plus ancienne au hasard, sinon une des plus
 * récentes, à tour de rôle selon le rang du jour (`turn`) pour ne pas reprendre la même d'un jour à l'autre.
 */
function preferRecent<T>(sets: { recent: T[]; older: T[] }, turn: number, avoid: T | null, rng: Rng): T | null {
  const older = sets.older.filter((x) => x !== avoid);
  const recent = sets.recent.filter((x) => x !== avoid);
  if (older.length > 0 && (recent.length === 0 || rng() < 1 / 3)) return pick(older, rng);
  if (recent.length === 0) return null;
  return recent[turn % recent.length];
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

/**
 * Comprendre à l'oreille et fabriquer la phrase : deux modèles différents tirés des leçons apprises, les plus
 * récentes d'abord. Avec un seul modèle possible, fabriquer prend une autre phrase du même modèle. Rien tant
 * qu'aucun modèle n'est possible.
 */
function patternCards(p: Progress, dayCount: number, rng: Rng): Card[] {
  const sets = byRecency(eligiblePatterns(p), (x) => x.lessonId);
  const hearPattern = preferRecent(sets, dayCount, null, rng);
  if (hearPattern === null) return [];
  const out: Card[] = [];
  let hear: Card | null = null;
  try {
    hear = hearCard(hearPattern, rng);
    out.push(hear);
  } catch {
    // Un modèle trop court ne donne pas de carte comprendre : la séance continue sans elle.
  }
  const buildPattern = preferRecent(sets, dayCount + 1, hearPattern, rng) ?? hearPattern;
  const n = buildPattern.fillers.length;
  let index = Math.floor(rng() * n);
  if (hear !== null && buildPattern === hearPattern) {
    // Le même modèle : une autre phrase que celle à comprendre.
    const heard = Number(hear.item.id.split('#')[1]);
    index = (heard + 1 + Math.floor(rng() * (n - 1))) % n;
  }
  try {
    out.push(buildCardAt(buildPattern, index, rng));
  } catch {
    // Pas assez de mots en trop : la séance continue sans fabriquer.
  }
  return out;
}

/** Répondre : une réplique d'une scène écoutée d'une leçon faite, les plus récentes d'abord ; null sinon. */
function replyFor(p: Progress, dayCount: number, rng: Rng): Card | null {
  const scenes = DIALOGUES.filter(
    (d) => p.scenesHeard.includes(d.id) && p.lessonsDone.includes(d.afterLesson) && replyTurns(d).length > 0,
  );
  const d = preferRecent(
    byRecency(scenes, (x) => x.afterLesson),
    dayCount,
    null,
    rng,
  );
  return d === null ? null : replyCard(d, pick(replyTurns(d), rng), rng);
}

function speakCards(p: Progress, items: Item[], rng: Rng): Card[] {
  if (!p.settings.speakCards) return [];
  return [...new Set(items)].slice(0, MAX_SPEAK).map((item) => card('speak', item, rng));
}

/** Une séance du jour composée, avec ce qu'il faut pour l'annoncer. */
interface Daily {
  plan: SessionPlan;
  /** Le nombre de cartes de l'échauffement. */
  warmup: number;
  /** Les nouveautés. */
  fresh: Item[];
  scene: boolean;
  game: boolean;
}

/**
 * La séance du jour, dans cet ordre : l'échauffement (au plus WARMUP_MAX mots à revoir) ; la leçon en cours (sa
 * scène si elle n'est pas écoutée, jusqu'à NEW_MAX nouveautés groupées puis un premier exercice guidé chacune, puis
 * un second exercice pour les nouveautés et les éléments de la leçon déjà vus) ; comprendre, fabriquer et
 * répondre, mêlés au hasard avec ces seconds exercices ; au plus MAX_SPEAK cartes dire ; le jeu. Puis les exercices
 * sont réarrangés pour que deux cartes voisines ne soient jamais de la même sorte. Au plus DAILY_CAP cartes hors jeu : on retire d'abord des seconds
 * exercices, puis comprendre ou fabriquer, puis des nouveautés (jamais sous 2), puis les cartes dire, puis
 * l'échauffement (jamais sous 4).
 * Programme fini et rien à revoir : révision libre non notée de WARMUP_MAX éléments appris tirés au hasard.
 */
function composeDaily(p: Progress, today: Day, rng: Rng): Daily {
  let lesson = currentLesson(p);
  const due = warmupItems(p, today);
  let kind: SessionKind = 'daily';
  let warmItems = due.slice(0, WARMUP_MAX);
  if (lesson === null && due.length === 0) {
    const learned = learnedByDue(p);
    if (learned.length > 0) {
      kind = 'review';
      warmItems = shuffle(learned, rng).slice(0, WARMUP_MAX);
    } else {
      // Rien d'appris mais toutes les leçons marquées faites (progression réparée) : ne jamais rendre une séance vide.
      lesson = firstUnseenLesson(p);
      if (lesson === null) {
        return { plan: { kind: 'review', scored: false, lessonId: null, cards: [] }, warmup: 0, fresh: [], scene: false, game: false };
      }
    }
  }

  const comp = new Composer(p, rng);
  const dayCount = dayRank(p, today);
  let warm = warmItems.flatMap((item) => comp.exercise(item, candidates(item, true)) ?? []);

  let fresh = lesson ? lesson.items.filter((item) => p.items[item.id] === undefined).slice(0, NEW_MAX) : [];
  const scene = lesson && fresh.length > 0 ? sceneOf(lesson.id) : undefined;
  const sceneCards = scene && !p.scenesHeard.includes(scene.id) ? [comp.add(sceneCard(scene))] : [];
  const discover = fresh.map((item) => comp.add(card('discover', item, rng)));
  let first = fresh.flatMap((item) => comp.exercise(item, FIRST) ?? []);
  const warmIds = new Set(warmItems.map((item) => item.id));
  const seenInLesson = (lesson?.items ?? []).filter((item) => p.items[item.id] !== undefined && !warmIds.has(item.id));
  let second = [
    ...fresh.flatMap((item) => comp.exercise(item, secondCandidates(item, false)) ?? []),
    ...seenInLesson.flatMap((item) => comp.exercise(item, candidates(item, true)) ?? []),
  ];
  let practice = patternCards(p, dayCount, rng).map((c) => comp.add(c));
  const reply = replyFor(p, dayCount, rng);
  const replies = reply ? [comp.add(reply)] : [];
  let speak = speakCards(p, [...fresh, ...warmItems], rng);

  // La borne : seconds exercices d'abord (la sorte la plus présente d'abord), puis le reste dans l'ordre annoncé.
  const total = (): number =>
    warm.length + sceneCards.length + fresh.length + first.length + second.length + practice.length + replies.length + speak.length;
  const typeCount = (t: CardType): number =>
    [...warm, ...first, ...second, ...practice, ...replies, ...speak].filter((c) => c.type === t).length;
  while (total() > DAILY_CAP && second.length > 0) {
    let worst = second.length - 1;
    for (let i = second.length - 1; i >= 0; i--) if (typeCount(second[i].type) > typeCount(second[worst].type)) worst = i;
    second = second.filter((_, i) => i !== worst);
  }
  if (total() > DAILY_CAP) practice = practice.slice(0, 1);
  while (total() > DAILY_CAP && fresh.length > 2) {
    const dropped = fresh.at(-1)!;
    fresh = fresh.slice(0, -1);
    discover.splice(discover.findIndex((c) => c.item.id === dropped.id), 1);
    first = first.filter((c) => c.item.id !== dropped.id);
    speak = speak.filter((c) => c.item.id !== dropped.id);
  }
  while (total() > DAILY_CAP && speak.length > 0) speak = speak.slice(0, -1);
  while (total() > DAILY_CAP && warm.length > 4) {
    const dropped = warm.at(-1)!;
    warm = warm.slice(0, -1);
    speak = speak.filter((c) => c.item.id !== dropped.item.id);
  }

  // Les seconds exercices, comprendre, fabriquer et répondre mêlés au hasard : la fin de séance change d'un jour à
  // l'autre ; les cartes dire viennent après.
  const cards = arrangeAll([
    ...warm,
    ...sceneCards,
    ...discover,
    ...first,
    ...shuffle([...second, ...practice, ...replies], rng),
    ...speak,
  ]);
  const game = gameFor(p, dayCount, cards, rng);
  const plan: SessionPlan = {
    kind,
    scored: kind === 'daily',
    lessonId: fresh.length > 0 && lesson ? lesson.id : null,
    cards: game ? [...cards, game] : cards,
  };
  return { plan, warmup: warm.length, fresh, scene: sceneCards.length > 0, game: game !== null };
}

/** La séance du jour, ou la révision libre quand le programme est fini. */
export function planDaily(p: Progress, today: Day, rng: Rng): SessionPlan {
  return composeDaily(p, today, rng).plan;
}

/** Ce que la séance du jour contiendra, en nombre d'éléments (pas de cartes). */
export interface DailyPreview {
  kind: 'daily' | 'review';
  /** Le nombre de nouveautés. */
  fresh: number;
  /** Le nombre de mots de l'échauffement. */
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
  const d = composeDaily(p, today, fixedRng());
  const lessons = allLessons();
  const lesson = currentLesson(p);
  return {
    kind: d.plan.kind === 'review' ? 'review' : 'daily',
    fresh: d.fresh.length,
    review: d.warmup,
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
 * Sans voix anglaise, les cartes qui demandent d'entendre sont remplacées par leur version écrite : écouter devient
 * reconnaître (l'anglais est affiché), épeler devient traduire (choix tirés avec `rng`), comprendre à l'oreille
 * devient fabriquer la même phrase. Une carte remplacée est retirée si son élément a déjà une carte de la sorte qui
 * la remplace. La scène et répondre restent : leur texte est affiché. Une même paire (élément, sorte) n'apparaît
 * donc jamais deux fois ; puis les exercices sont réarrangés pour que deux voisines ne soient pas de la même sorte.
 */
export function withoutListen(plan: SessionPlan, rng: Rng): SessionPlan {
  const present = new Set(plan.cards.map((c) => `${c.type}:${c.item.id}`));
  const cards: Card[] = [];
  let changed = false;
  for (const c of plan.cards) {
    const type: CardType | undefined =
      c.type === 'listen' ? 'recognize' : c.type === 'spell' ? 'translate' : c.type === 'hear' ? 'build' : undefined;
    if (type === undefined) {
      cards.push(c);
      continue;
    }
    changed = true;
    const key = `${type}:${c.item.id}`;
    if (present.has(key)) continue;
    const replaced = replacement(c, type, rng);
    if (replaced === null) continue;
    present.add(key);
    cards.push(replaced);
  }
  return changed ? { ...plan, cards: arrangeAll(cards) } : plan;
}

/** La version écrite d'une carte d'écoute ; null si elle ne peut pas être fabriquée. */
function replacement(c: Card, type: CardType, rng: Rng): Card | null {
  if (type === 'recognize') return { ...c, type };
  if (type === 'translate') return card(type, c.item, rng);
  const [patternId, rank] = c.item.id.split('#');
  const pattern = PATTERNS.find((x) => x.id === patternId);
  if (pattern === undefined) return null;
  try {
    return buildCardAt(pattern, Number(rank), rng);
  } catch {
    return null;
  }
}

/**
 * Une leçon entière d'un coup : sa scène si elle a encore un élément pas vu et que la scène n'est pas écoutée ; ses
 * éléments par groupes de NEW_MAX, chaque groupe de cartes découvrir suivi d'un premier exercice guidé pour chacun ;
 * puis un second exercice pour chacun, comprendre, fabriquer, répondre, les cartes dire et le jeu, avec les mêmes
 * règles de variété que la séance du jour, sans borne. Une leçon déjà faite se refait sans la scène, non notée.
 */
export function planLesson(p: Progress, lessonId: string, rng: Rng): SessionPlan {
  const lesson = allLessons().find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`Leçon inconnue : ${lessonId}`);
  const done = p.lessonsDone.includes(lessonId);
  if (!done && currentLesson(p)?.id !== lessonId) {
    throw new Error(`Leçon pas encore ouverte : ${lessonId}`);
  }

  const comp = new Composer(p, rng);
  const seen = (item: Item): boolean => p.items[item.id] !== undefined;
  const scene = sceneOf(lessonId);
  const unseen = lesson.items.some((item) => !seen(item));
  const cards: Card[] = scene && unseen && !p.scenesHeard.includes(scene.id) ? [comp.add(sceneCard(scene))] : [];
  for (let i = 0; i < lesson.items.length; i += NEW_MAX) {
    const group = lesson.items.slice(i, i + NEW_MAX);
    cards.push(...group.map((item) => comp.add(card('discover', item, rng))));
    cards.push(...group.flatMap((item) => comp.exercise(item, FIRST) ?? []));
  }
  const second = lesson.items.flatMap((item) => comp.exercise(item, secondCandidates(item, seen(item))) ?? []);
  const dayCount = dayRank(p, null);
  const practice = patternCards(p, dayCount, rng).map((c) => comp.add(c));
  const reply = replyFor(p, dayCount, rng);
  cards.push(...shuffle([...second, ...practice, ...(reply ? [comp.add(reply)] : [])], rng));
  cards.push(...speakCards(p, lesson.items, rng));

  const arranged = arrangeAll(cards);
  const game = gameFor(p, dayCount, arranged, rng);
  return { kind: 'lesson', scored: !done, lessonId, cards: game ? [...arranged, game] : arranged };
}

/**
 * Revoir les mots qui résistent : au plus DIFFICULT_MAX éléments qui ont résisté (ceux qui ont le plus d'erreurs
 * d'abord, puis l'ordre du programme), un exercice guidé puis un autre exercice chacun, jamais deux cartes de même
 * sorte à la suite. Notée, sans jeu ; vide s'il n'y a aucun mot qui résiste.
 */
export function planDifficult(p: Progress, rng: Rng): SessionPlan {
  const items = allLessons()
    .flatMap((l) => l.items)
    .filter((item) => p.items[item.id] !== undefined && isDifficult(p.items[item.id]))
    .map((item, order) => ({ item, order, misses: p.items[item.id].misses }))
    .sort((a, b) => b.misses - a.misses || a.order - b.order)
    .slice(0, DIFFICULT_MAX)
    .map((x) => x.item);
  const comp = new Composer(p, rng);
  const guided = items.flatMap((item) => comp.exercise(item, GUIDED) ?? []);
  const other = items.flatMap(
    (item) => comp.exercise(item, candidates(item, true).filter((t) => !GUIDED.includes(t))) ?? [],
  );
  return { kind: 'review', scored: true, lessonId: null, cards: arrangeAll([...guided, ...other]) };
}

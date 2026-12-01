import type { Item, Lesson } from '../content/types';
import { allLessons } from '../content';
import { PATTERNS } from '../content/patterns';
import type { Pattern } from '../content/patterns/types';
import { DIALOGUES, sceneOf } from '../content/dialogues';
import type { Dialogue } from '../content/dialogues/types';
import { addDays, type Day } from './dates';
import type { Progress } from './progress';
import { isDue, type ItemState } from './srs';
import { pickChoices, shuffle, type Rng } from './choices';
import {
  MATCH_PAIRS,
  MEMORY_PAIRS,
  buildCardAt,
  canBuildAt,
  canHear,
  canSpell,
  gameCard,
  INTRO_TYPES,
  gameGroup,
  gapCard,
  hearCardAt,
  replyCard,
  replyTurns,
  sceneCard,
  spellCard,
  spellTarget,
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
 * Au plus NEW_MAX nouveautés par séance ; au plus DAILY_CAP cartes dans une séance du jour, jeux non compris ; au
 * plus MAX_SPEAK cartes dire ; au plus WARMUP_FIRST révisions avant la leçon (scène ou première découverte) ; au
 * plus PRACTICE_MAX cartes comprendre, autant de fabriquer et de répondre.
 */
export const NEW_MAX = 4,
  DAILY_CAP = 20,
  MAX_SPEAK = 2,
  WARMUP_FIRST = 3,
  PRACTICE_MAX = 2;

/**
 * Le geste que demande chaque sorte de carte : choisir une réponse proposée, assembler des morceaux (lettres, mots),
 * dire à voix haute, jouer (paires, relier), ou suivre (découvrir, écouter la scène). La variété d'une séance se
 * compte en gestes, pas en sortes.
 */
export type Gesture = 'choisir' | 'assembler' | 'dire' | 'jouer' | 'suivre';
export const GESTURE_OF: Readonly<Record<CardType, Gesture>> = {
  recognize: 'choisir',
  truefalse: 'choisir',
  listen: 'choisir',
  translate: 'choisir',
  hear: 'choisir',
  reply: 'choisir',
  gap: 'choisir',
  order: 'assembler',
  build: 'assembler',
  spell: 'assembler',
  speak: 'dire',
  memory: 'jouer',
  match: 'jouer',
  discover: 'suivre',
  scene: 'suivre',
};
/** Jamais plus de CHOICE_RUN_MAX cartes « choisir » à la suite, dans la séance prévue comme dans la séance jouée. */
export const CHOICE_RUN_MAX = 3;
/**
 * Au plus CHOICE_SHARE_MAX de cartes « choisir » parmi les exercices (tout sauf les cartes « suivre » et le jeu
 * final) d'une séance d'au moins CHOICE_SHARE_FROM exercices ; CHOICE_SHARE_HARD quand plus de la moitié des
 * éléments de la séance résistent. Le planificateur tient cette part dans toute séance, petite ou grande.
 */
export const CHOICE_SHARE_MAX = 0.55,
  CHOICE_SHARE_HARD = 0.65,
  CHOICE_SHARE_FROM = 10;
/** Un mot court : au plus SHORT_SPELL lettres. Épeler est permis le jour de sa découverte, et s'il résiste. */
export const SHORT_SPELL = 6;
/**
 * Les nouveautés arrivent DISCOVER_RUN par DISCOVER_RUN : deux découvertes, leurs premiers exercices, puis les deux
 * suivantes ; jamais plus de DISCOVER_RUN cartes « découvrir » à la suite.
 */
export const DISCOVER_RUN = 2;
/**
 * Au plus INTRO_MAX sortes de carte encore jamais présentées (écran « Nouveau jeu ») dans une séance ; les jeux puis
 * les cartes des nouveautés passent devant les révisions.
 */
export const INTRO_MAX = 2;

/**
 * Le rattrapage : selon le nombre de mots dus avant la séance (au plus `maxDue`), combien de révisions et de
 * nouveautés ; au-delà de 45 mots dus, une nouveauté un jour sur trois seulement (`every` : selon le rang du jour),
 * pour qu'une élève en retard découvre encore, lentement, sans jamais s'arrêter pour toujours.
 */
export const CATCH_UP: readonly { maxDue: number; reviews: number; fresh: number; every: number }[] = [
  { maxDue: 12, reviews: 6, fresh: 4, every: 1 },
  { maxDue: 30, reviews: 8, fresh: 4, every: 1 },
  { maxDue: 45, reviews: 12, fresh: 2, every: 1 },
  { maxDue: Infinity, reviews: 14, fresh: 1, every: 3 },
];
/** À partir de ce nombre de mots qui résistent, au plus SLOW_FRESH nouveautés par séance. */
export const DIFFICULT_SLOWDOWN = 12,
  SLOW_FRESH = 2;

/** Jamais moins de MIN_REVIEWS révisions quand des mots sont dus (borne, variété). */
const MIN_REVIEWS = 4;
/** Au plus DIFFICULT_MAX mots dans la séance « revoir les mots qui résistent ». */
const DIFFICULT_MAX = 10;
/** Le premier exercice d'une nouveauté, le jour où elle est découverte. */
const FIRST_NEW: readonly CardType[] = ['recognize', 'truefalse', 'listen'];
/** Les exercices de production : ceux d'un mot de niveau 3 ou plus. */
const PRODUCTION: readonly CardType[] = ['translate', 'spell', 'order'];
const GAMES: readonly CardType[] = ['match', 'memory'];

const isChoice = (t: CardType): boolean => GESTURE_OF[t] === 'choisir';
const isGameType = (t: CardType): boolean => GAMES.includes(t);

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
  const offered = dayRank(p, today) % step.every === 0 ? step.fresh : 0;
  const fresh = difficult >= DIFFICULT_SLOWDOWN ? Math.min(offered, SLOW_FRESH) : offered;
  return { reviews: step.reviews, fresh };
}

/**
 * Vrai pour un élément vu pour la première fois aujourd'hui, dans une séance plus tôt : niveau 1 et échéance
 * demain. C'est exactement l'état que laisse `firstSeen(today)` : une découverte du jour, ou un mot raté aujourd'hui
 * (remis au niveau 1), qui mérite la même douceur. Sans jour connu, faux.
 */
export function newToday(s: ItemState, today: Day | null): boolean {
  return today !== null && s.level === 1 && s.due === addDays(today, 1);
}

/** Un mot qu'on peut épeler le jour de sa découverte, ou quand il résiste : au plus SHORT_SPELL lettres. */
const shortSpell = (item: Item): boolean => canSpell(item) && spellTarget(item).length <= SHORT_SPELL;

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
 * Les exercices d'un élément le jour de sa découverte : guidés (reconnaître, vrai ou faux, écouter), épeler pour un
 * mot court (les lettres sont données), mot manquant et remettre dans l'ordre pour une phrase ; jamais traduire.
 */
function sameDay(item: Item, voice: boolean): CardType[] {
  if (item.kind === 'phrase') return [...firstNew(voice), ...(canGap(item) ? ['gap' as const] : []), 'order'];
  return [...firstNew(voice), ...(voice && shortSpell(item) ? ['spell' as const] : [])];
}

/**
 * Ce que les règles permettent pour un élément déjà vu : vu pour la première fois aujourd'hui, les exercices du
 * jour de la découverte ; sinon son dernier exercice écarté s'il reste au moins deux autres sortes, puis seulement
 * les guidés s'il résiste, ou seulement la production à partir du niveau 3, quand il y en a.
 */
function allowedFor(item: Item, s: ItemState, voice: boolean, today: Day | null): CardType[] {
  if (newToday(s, today)) {
    const options = sameDay(item, voice);
    const kept = options.filter((t) => t !== s.last);
    return kept.length >= 2 ? kept : options;
  }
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
 * Les sortes « assembler » qu'on peut donner à un élément à la place d'une carte « choisir » (ou en plus) : jamais
 * son dernier exercice. Le jour de sa découverte, ou s'il résiste : épeler un mot court (avec la voix anglaise),
 * remettre une phrase dans l'ordre. Un élément qui résiste a fait au moins deux erreurs, donc déjà été vu au moins
 * deux fois. Sinon : les sortes « assembler » que ses règles permettent.
 */
function assembleFor(item: Item, s: ItemState | undefined, voice: boolean, today: Day | null): CardType[] {
  const gentle = (): CardType[] => (item.kind === 'phrase' ? ['order'] : voice && shortSpell(item) ? ['spell'] : []);
  const options = s === undefined || newToday(s, today) || isDifficult(s) ? gentle() : allowedFor(item, s, voice, today);
  return options.filter((t) => GESTURE_OF[t] === 'assembler' && t !== s?.last);
}

/** La carte d'un exercice pour un élément. */
function exerciseCard(type: CardType, item: Item, rng: Rng): Card {
  if (type === 'truefalse') return trueFalseCard(item, rng);
  if (type === 'spell') return spellCard(item, rng);
  if (type === 'gap') return gapCard(item, rng) ?? card('order', item, rng);
  return card(type, item, rng);
}

/** Le rôle d'une carte dans la composition : ce qui décide de ce qu'on peut retirer ou changer. */
type Role = 'review' | 'scene' | 'discover' | 'first' | 'second' | 'extra' | 'practice' | 'speak';

/** Une carte prévue, avec son rôle. */
interface Slot {
  card: Card;
  role: Role;
}

/** Ce qu'une séance contient déjà : les sortes de chaque élément, et combien de cartes de chaque sorte. */
class Composer {
  private readonly used = new Map<string, Set<CardType>>();
  private readonly count = new Map<CardType, number>();

  /** `blocked` : les sortes qu'aucune carte ne peut prendre dans cette séance (« Nouveau jeu » de trop). */
  constructor(
    private readonly rng: Rng,
    private readonly blocked: ReadonlySet<CardType> = new Set(),
  ) {}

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
   * moins présente dans la séance, une sorte hors du geste « choisir » passant devant à égalité (`nonChoice` :
   * toujours devant) ; au hasard entre égales ; jamais une sorte bloquée. null si rien n'est possible.
   */
  exercise(item: Item, pool: readonly CardType[], nonChoice = false): Card | null {
    const options = pool.filter((t) => !this.has(item.id, t) && !this.blocked.has(t));
    if (options.length === 0) return null;
    // À égalité : hors « choisir » et traduire (le plus exigeant des « choisir ») d'abord, puis les autres.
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
  /**
   * Les jeux de paires du milieu (un dans une séance du jour) : après les découvertes de leurs mots, pas dans le
   * premier tiers, jamais en dernier.
   */
  mids: Card[];
}

/** Le nombre d'essais de l'arrangement avant d'y renoncer. */
const ARRANGE_BUDGET = 6000;

/** La carte qui ouvre la leçon dans une suite : la scène, sinon la première découverte. */
const lessonStart = (cards: Card[]): Card | undefined =>
  cards.find((c) => c.type === 'scene') ?? cards.find((c) => c.type === 'discover');

/** Vrai si un jeu du milieu doit encore attendre la découverte d'un de ses mots. */
const waitsForDiscover = (mid: Card, rest: Card[]): boolean => {
  const words = new Set((mid.group ?? [mid.item]).map((i) => i.id));
  return rest.some((o) => o.type === 'discover' && words.has(o.item.id));
};

/**
 * Range les cartes (sans le jeu final) : jamais deux voisines de même sorte, sauf des découvertes (au plus
 * DISCOVER_RUN à la suite) ; jamais plus de CHOICE_RUN_MAX cartes « choisir » à la suite ; la scène avant les
 * découvertes ; les cartes d'un même élément dans l'ordre reçu (un exercice après sa découverte) ; la leçon ouverte au
 * plus tard au rang `startBy` ; les jeux du milieu à leur place. Suit l'ordre reçu autant que possible, sépare de
 * préférence deux cartes d'un même élément (sauf juste après une découverte : les premiers exercices gardent l'ordre
 * tiré), revient en arrière au besoin. null si aucun arrangement n'est trouvé.
 */
function arrange(cards: Card[], rules: ArrangeRules): Card[] | null {
  let budget = ARRANGE_BUDGET;
  const start = lessonStart(cards);
  const total = cards.length;
  const choices = (list: Card[]): number => list.filter((c) => isChoice(c.type)).length;

  const isMid = (c: Card): boolean => rules.mids.includes(c);
  const allowedNext = (c: Card, rest: Card[], out: Card[]): boolean => {
    const before = out.at(-1);
    const left = rest.filter((o) => o !== c);
    // Un jeu du milieu ne finit jamais la suite.
    if (left.length > 0 ? left.every(isMid) : isMid(c)) return false;
    if (isMid(c)) {
      if (waitsForDiscover(c, rest) || out.length < Math.floor(total / 3)) return false;
    } else {
      // L'ordre reçu entre cartes d'un même élément (les jeux du milieu n'en font pas partie) ; les découvertes après
      // la scène.
      const at = rest.indexOf(c);
      if (rest.slice(0, at).some((o) => !isMid(o) && o.item.id === c.item.id)) return false;
    }
    if (c.type === 'discover' && rest.some((o) => o.type === 'scene')) return false;
    if (start !== undefined && rules.startBy !== null && rest.includes(start) && out.length >= rules.startBy && c !== start) {
      return false;
    }
    if (before !== undefined && c.type === before.type) {
      if (c.type !== 'discover') return false;
      let run = 0;
      for (let i = out.length - 1; i >= 0 && out[i].type === 'discover'; i--) run++;
      if (run >= DISCOVER_RUN) return false;
    }
    let run = 0;
    for (let i = out.length - 1; i >= 0 && isChoice(out[i].type); i--) run++;
    if (isChoice(c.type) && run >= CHOICE_RUN_MAX) return false;
    // Ce qui reste doit encore pouvoir se ranger.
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
    const ordered =
      before?.type === 'discover'
        ? options
        : [...options.filter((c) => c.item.id !== before?.item.id), ...options.filter((c) => c.item.id === before?.item.id)];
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
 * même sorte (au plus DISCOVER_RUN découvertes à la suite), sinon la première ; l'ordre entre cartes d'un même
 * élément reste. Les jeux du milieu sont remis ensuite au milieu, après les découvertes de leurs mots.
 */
function arrangeGreedy(cards: Card[], mids: Card[]): Card[] {
  const rest = cards.filter((c) => !mids.includes(c));
  const out: Card[] = [];
  while (rest.length > 0) {
    const ready = rest.filter(
      (c, i) =>
        !rest.slice(0, i).some((o) => o.item.id === c.item.id) &&
        !(c.type === 'discover' && rest.some((o) => o.type === 'scene')),
    );
    const before = out.at(-1);
    const discoverRun = (): number => {
      let run = 0;
      for (let i = out.length - 1; i >= 0 && out[i].type === 'discover'; i--) run++;
      return run;
    };
    const next =
      ready.find((c) => c.type !== before?.type || (c.type === 'discover' && discoverRun() < DISCOVER_RUN)) ?? ready[0] ?? rest[0];
    out.push(next);
    rest.splice(rest.indexOf(next), 1);
  }
  mids.forEach((mid, k) => {
    const words = new Set((mid.group ?? [mid.item]).map((i) => i.id));
    const after = out.reduce((last, c, i) => (c.type === 'discover' && words.has(c.item.id) ? i + 1 : last), 0);
    const share = Math.floor((out.length * (k + 1)) / (mids.length + 1));
    out.splice(Math.min(out.length - 1, Math.max(after, share)), 0, mid);
  });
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
    if (victim === undefined) return arrangeGreedy(current, rules.mids);
    current = current.filter((c) => c !== victim);
  }
}

/** Le rang du jour : aujourd'hui compte une seule fois, pour que le jour reste le même toute la journée. */
function dayRank(p: Progress, today: Day | null): number {
  return p.daysVisited.filter((d) => d !== today).length + 1;
}

/** Les éléments du programme d'une liste de cartes, sans doublon, dans l'ordre (les éléments fabriqués exclus). */
function programItemsOf(slots: Slot[]): Item[] {
  const out = new Map<string, Item>();
  for (const s of slots) if (s.role !== 'practice' && s.role !== 'scene' && !out.has(s.card.item.id)) out.set(s.card.item.id, s.card.item);
  return [...out.values()];
}

/** Vrai si plus de la moitié des éléments de la séance résistent. */
function dominated(p: Progress, slots: Slot[]): boolean {
  const items = programItemsOf(slots);
  const hard = items.filter((i) => p.items[i.id] !== undefined && isDifficult(p.items[i.id]));
  return hard.length * 2 > items.length;
}

/**
 * Le jeu de paires du milieu de la séance (4 paires, geste « jouer », jamais noté ni remis). Ses mots : d'abord les
 * nouveautés de la séance, les mots découverts plus tôt dans la journée, puis les mots récents (niveau 1 ou 2), puis
 * ceux qui résistent et les autres révisions ; dans une séance où la plupart des éléments résistent, ceux qui
 * résistent d'abord. À défaut, des mots appris. null s'il n'y a pas 4 mots courts, ou si les paires cachées sont
 * bloquées (« Nouveau jeu » de trop).
 */
function midGame(p: Progress, today: Day | null, slots: Slot[], fresh: Item[], rng: Rng, blocked: ReadonlySet<CardType>): Card | null {
  if (blocked.has('memory')) return null;
  const items = programItemsOf(slots);
  const st = (i: Item): ItemState | undefined => p.items[i.id];
  const hard = items.filter((i) => st(i) !== undefined && isDifficult(st(i)!));
  const seen = items.filter((i) => st(i) !== undefined);
  const recent = seen.filter((i) => st(i)!.level <= 2);
  const todays = allLessons()
    .flatMap((l) => l.items)
    .filter((i) => st(i) !== undefined && newToday(st(i)!, today));
  const tiers = dominated(p, slots)
    ? [hard, fresh, todays, seen, learnedByDue(p)]
    : [fresh, todays, recent, hard, seen, learnedByDue(p)];
  const group = gameGroup(tiers, rng);
  if (group.length < MEMORY_PAIRS) return null;
  const chosen = group.slice(0, MEMORY_PAIRS);
  return { type: 'memory', item: chosen[0], choices: [], group: chosen };
}

/**
 * Le jeu final, après toutes les cartes. Avec un jeu de paires au milieu, seulement sur d'autres mots que les siens
 * (jamais deux jeux sur les mêmes mots) : relier dès 5 autres mots (ceux de la séance d'abord, puis d'autres appris),
 * d'autres paires cachées dès 4 ; sinon pas de jeu final (le jeu du milieu est le jeu du jour, la séance finit sur son
 * dernier exercice). Sans jeu au milieu : le jeu du jour habituel (gameCard). Jamais un jeu bloqué.
 */
function finalGame(
  p: Progress,
  dayCount: number,
  slots: Slot[],
  mid: Card | null,
  rng: Rng,
  blocked: ReadonlySet<CardType>,
): Card | null {
  const items = programItemsOf(slots);
  const allowed = GAMES.filter((t) => !blocked.has(t));
  if (mid === null) return items.length === 0 ? null : gameCard(p, items, dayCount, rng, allowed);
  const used = new Set((mid.group ?? []).map((i) => i.id));
  const others = (list: Item[]): Item[] => list.filter((i) => !used.has(i.id));
  const group = gameGroup([others(items), others(learnedByDue(p))], rng);
  if (group.length >= MATCH_PAIRS && allowed.includes('match')) {
    return { type: 'match', item: group[0], choices: [], group: group.slice(0, MATCH_PAIRS) };
  }
  if (group.length >= MEMORY_PAIRS && allowed.includes('memory')) {
    return { type: 'memory', item: group[0], choices: [], group: group.slice(0, MEMORY_PAIRS) };
  }
  return null;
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

/**
 * Les phrases modèles qu'on peut proposer : celles des leçons dont tous les éléments, et tous ceux des leçons
 * d'avant, étaient vus avant la séance (les mots d'une phrase modèle viennent de sa leçon et des précédentes).
 */
function eligiblePatterns(p: Progress): Pattern[] {
  const known = new Set<string>();
  for (const l of allLessons()) {
    if (!l.items.every((item) => p.items[item.id] !== undefined)) break;
    known.add(l.id);
  }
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
 * Sans voix anglaise, pas de carte comprendre. Aucune carte d'une sorte bloquée.
 */
function practiceCards(
  p: Progress,
  dayCount: number,
  rng: Rng,
  voice: boolean,
  blocked: ReadonlySet<CardType>,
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
  const made = (type: CardType, lines: Line[]): Card[] => (blocked.has(type) ? [] : lines.map((l) => l.make()));
  return { hear: made('hear', hearLines), build: made('build', buildLines), reply: made('reply', replyLines) };
}

/** Au plus MAX_SPEAK cartes dire, sur les éléments donnés dans l'ordre, si le réglage le permet. */
function speakCards(p: Progress, items: Item[], rng: Rng): Card[] {
  if (!p.settings.speakCards) return [];
  return [...new Set(items)].slice(0, MAX_SPEAK).map((item) => card('speak', item, rng));
}

/** Les jeux qui terminent une suite de cartes (le jeu final). */
function trailingGames(cards: Card[]): number {
  let n = 0;
  while (n < cards.length && isGameType(cards[cards.length - 1 - n].type)) n++;
  return n;
}

/** Les exercices d'une suite de cartes : tout sauf les cartes « suivre » (découvrir, scène) et le jeu final. */
export function exerciseCards(cards: Card[]): Card[] {
  const end = cards.length - trailingGames(cards);
  return cards.filter((c, i) => i < end && GESTURE_OF[c.type] !== 'suivre');
}

/** La part de « choisir » parmi les exercices d'une suite de cartes ; 0 sans exercice. */
export function choiceShare(cards: Card[]): number {
  const ex = exerciseCards(cards);
  return ex.length === 0 ? 0 : ex.filter((c) => isChoice(c.type)).length / ex.length;
}

/** Ce qu'il faut pour remettre de la variété dans une séance. */
interface Balance {
  p: Progress;
  today: Day | null;
  voice: boolean;
  comp: Composer;
  /** 1 s'il y a un jeu de paires au milieu (un exercice « jouer » de plus), sinon 0. */
  jouer: number;
  /** Les mots du jeu du milieu : leur premier exercice peut céder la place au jeu. */
  midWords: Set<string>;
  /** Les cartes comprendre, fabriquer, répondre écartées par la borne. */
  spare: Slot[];
  /** Vrai s'il reste de la place pour une carte de plus. */
  room: (slots: Slot[]) => boolean;
}

/**
 * Remet de la variété de gestes dans les cartes prévues : tant que la part de « choisir » dépasse CHOICE_SHARE_MAX
 * (CHOICE_SHARE_HARD quand la plupart des éléments résistent), ou qu'il n'y a aucune carte « assembler » alors qu'on
 * pourrait en donner une :
 * 1. retire un second exercice « choisir » ;
 * 2. change une carte « choisir » (révision ou second exercice) en carte « assembler » permise (assembleFor) ;
 * 3. s'il y a de la place : remet une carte fabriquer ou dire écartée par la borne, sinon ajoute à un élément de la
 *    séance une carte « assembler » qu'il n'a pas ;
 * 5. retire le premier exercice d'un mot découvert dans la séance qui est dans le jeu de paires du milieu et n'a pas
 *    d'autre exercice (le jeu le fait travailler), ou d'une phrase découverte qui sera remise dans l'ordre ;
 * 6. retire une révision qui ne peut être que « choisir » (elle reste due pour la séance suivante), jamais sous
 *    MIN_REVIEWS révisions ;
 * 7. retire une carte comprendre ou répondre en double, puis une seule.
 * Une nouveauté n'est jamais retirée (sa découverte reste). Puis, s'il reste de la place, les cartes comprendre et
 * répondre écartées par la borne reviennent tant que la part de « choisir » le permet.
 */
function rebalance(slots: Slot[], b: Balance): Slot[] {
  let out = slots;
  const tooMany = (): boolean => {
    const ex = out.filter((s) => GESTURE_OF[s.card.type] !== 'suivre');
    const total = ex.length + b.jouer;
    const limit = dominated(b.p, out) ? CHOICE_SHARE_HARD : CHOICE_SHARE_MAX;
    return ex.filter((s) => isChoice(s.card.type)).length > limit * total + 1e-9;
  };
  const noAssemble = (): boolean => !out.some((s) => GESTURE_OF[s.card.type] === 'assembler');
  const remove = (victim: Slot): void => {
    b.comp.remove(victim.card);
    out = out.filter((s) => s !== victim);
  };
  // La sorte la plus présente d'abord ; à égalité, la plus tardive.
  const mostUsed = (list: Slot[]): Slot | undefined =>
    [...list].reverse().sort((x, y) => b.comp.uses(y.card.type) - b.comp.uses(x.card.type))[0];
  const convert = (): boolean => {
    const movable = out.filter((s) => (s.role === 'review' || s.role === 'second') && isChoice(s.card.type));
    const order = [...movable].reverse().sort((x, y) => b.comp.uses(y.card.type) - b.comp.uses(x.card.type));
    for (const target of order) {
      const item = target.card.item;
      const pool = assembleFor(item, b.p.items[item.id], b.voice, b.today);
      b.comp.remove(target.card);
      const changed = b.comp.exercise(item, pool);
      if (changed === null) {
        b.comp.add(target.card);
        continue;
      }
      out = out.map((s) => (s === target ? { ...s, card: changed } : s));
      return true;
    }
    return false;
  };
  const addExtra = (): boolean => {
    const owners = programItemsOf(out.filter((s) => s.role === 'review' || s.role === 'first' || s.role === 'second'));
    for (const item of owners) {
      const pool = assembleFor(item, b.p.items[item.id], b.voice, b.today).filter((t) => !b.comp.has(item.id, t));
      const c = pool.length > 0 ? b.comp.exercise(item, pool) : null;
      if (c === null) continue;
      out = [...out, { card: c, role: 'extra' }];
      return true;
    }
    return false;
  };

  for (let guard = 0; guard < 120; guard++) {
    const need = tooMany();
    if (!need && !noAssemble()) break;
    if (need) {
      const second = mostUsed(out.filter((s) => s.role === 'second' && isChoice(s.card.type)));
      if (second) {
        remove(second);
        continue;
      }
    }
    if (convert()) continue;
    if (b.room(out)) {
      const back = b.spare.find((s) => !isChoice(s.card.type));
      if (back) {
        b.spare.splice(b.spare.indexOf(back), 1);
        b.comp.add(back.card);
        out = [...out, back];
        continue;
      }
      if (addExtra()) continue;
    }
    if (!need) break;
    const alone = (s: Slot): boolean =>
      !out.some((o) => o !== s && o.card.item.id === s.card.item.id && GESTURE_OF[o.card.type] !== 'suivre' && o.role !== 'speak');
    // Une phrase découverte qui sera remise dans l'ordre plus loin peut aussi laisser son premier exercice.
    const ordered = (s: Slot): boolean =>
      s.card.item.kind === 'phrase' && out.some((o) => o.card.item.id === s.card.item.id && o.card.type === 'order');
    const first = [...out].reverse().find((s) => s.role === 'first' && ((b.midWords.has(s.card.item.id) && alone(s)) || ordered(s)));
    if (first) {
      remove(first);
      continue;
    }
    // Une révision qui ne peut être que « choisir » attend la séance suivante (elle reste due), jamais sous 4.
    const reviews = out.filter((s) => s.role === 'review');
    const waiting =
      reviews.length > MIN_REVIEWS
        ? [...reviews].reverse().find((s) => isChoice(s.card.type) && assembleFor(s.card.item, b.p.items[s.card.item.id], b.voice, b.today).length === 0)
        : undefined;
    if (waiting) {
      remove(waiting);
      continue;
    }
    const doubled = mostUsed(
      out.filter((s) => s.role === 'practice' && isChoice(s.card.type) && out.filter((o) => o.card.type === s.card.type).length > 1),
    );
    if (doubled) {
      remove(doubled);
      continue;
    }
    const practice = mostUsed(out.filter((s) => s.role === 'practice' && isChoice(s.card.type)));
    if (practice) {
      remove(practice);
      continue;
    }
    break;
  }
  // De la place reste : les cartes comprendre et répondre écartées par la borne reviennent, tant que la part de
  // « choisir » le permet.
  for (const back of [...b.spare]) {
    if (back.role !== 'practice' || !b.room(out)) continue;
    out = [...out, back];
    if (tooMany()) {
      out = out.slice(0, -1);
      continue;
    }
    b.spare.splice(b.spare.indexOf(back), 1);
    b.comp.add(back.card);
  }
  return out;
}

/** Les cartes à retirer d'abord quand aucun arrangement ne tient : des cartes « choisir » qu'on peut perdre. */
function dropOrderFor(slots: Slot[], keepReviews: number): (cards: Card[]) => Card[] {
  const roleOf = new Map(slots.map((s) => [s.card, s.role]));
  return (cards) => {
    const choice = cards.filter((c) => isChoice(c.type)).reverse();
    const reviews = cards.filter((c) => roleOf.get(c) === 'review').length;
    return [
      ...choice.filter((c) => roleOf.get(c) === 'second' || roleOf.get(c) === 'extra'),
      ...(reviews > keepReviews ? choice.filter((c) => roleOf.get(c) === 'review') : []),
    ];
  };
}

/**
 * L'ordre de départ : les cartes d'avant la leçon, la leçon, puis le reste mêlé, les cartes dire réparties, le jeu
 * de paires au milieu (après la leçon).
 */
function initialOrder(pre: Card[], lesson: Card[], mixed: Card[], speak: Card[], mid: Card | null): Card[] {
  const rest = [...mixed];
  // Une carte dire au milieu du reste, l'autre plus loin : jamais les deux collées à la fin.
  speak.forEach((s, k) => {
    const at = Math.min(rest.length, Math.floor((rest.length * (k + 2)) / (speak.length + 2)) + k);
    rest.splice(at, 0, s);
  });
  const all = [...pre, ...lesson, ...rest];
  if (mid !== null) all.splice(Math.max(pre.length + lesson.length, Math.floor(all.length / 2)), 0, mid);
  return all;
}

/** Le premier exercice d'une nouveauté : guidé, écouter seulement avec la voix anglaise. */
const firstNew = (voice: boolean): CardType[] => FIRST_NEW.filter((t) => voice || !NEEDS_VOICE.includes(t));

/**
 * Le second exercice d'une nouveauté le jour de sa découverte : jamais traduire ; épeler un mot court (avec la voix
 * anglaise), sinon un autre guidé ; pour une phrase, mot manquant ou remettre dans l'ordre.
 */
function secondNew(item: Item, voice: boolean): CardType[] {
  if (item.kind === 'phrase') return [...(canGap(item) ? ['gap' as const] : []), 'order'];
  return sameDay(item, voice);
}

/**
 * La leçon dans l'ordre : les nouveautés DISCOVER_RUN par DISCOVER_RUN, chaque groupe de découvertes suivi des
 * premiers exercices de ses éléments, dans un ordre tiré au hasard (pas toujours celui des découvertes). Avec 3
 * nouveautés : deux puis une ; avec 1 ou 2 : ensemble.
 */
function pairedLesson(discover: Card[], first: Card[], rng: Rng): Card[] {
  const out: Card[] = [];
  for (let i = 0; i < discover.length; i += DISCOVER_RUN) {
    const group = discover.slice(i, i + DISCOVER_RUN);
    const ids = new Set(group.map((c) => c.item.id));
    out.push(
      ...group,
      ...shuffle(
        first.filter((c) => ids.has(c.item.id)),
        rng,
      ),
    );
  }
  return out;
}

/**
 * Au plus INTRO_MAX sortes encore jamais présentées dans une séance. `compose` fait la séance avec un tirage, en
 * bloquant les sortes données. Les sortes permises se décident sur la séance composée sans blocage avec un tirage fixe
 * (elles ne dépendent que de la progression : l'annonce et la séance bloquent les mêmes) : si elle en présente plus
 * de INTRO_MAX, on garde dans cet ordre celles des jeux, puis celles des cartes des nouveautés du jour, puis les
 * autres ; à égalité, un autre geste que « choisir » d'abord (une carte « choisir » a toujours une remplaçante déjà
 * connue), puis la première venue. Toutes les autres sortes pas encore présentées sont bloquées : une carte prend
 * alors une autre sorte que ses règles permettent, déjà présentée ; sinon elle n'est pas donnée.
 */
function withIntroLimit<T>(p: Progress, rng: Rng, cardsOf: (x: T) => Card[], compose: (blocked: ReadonlySet<CardType>, rng: Rng) => T): T {
  const unseen = (t: CardType): boolean => INTRO_TYPES.includes(t) && !p.seenIntros.includes(t);
  if (!CARD_TYPES.some(unseen)) return compose(new Set(), rng);
  const cards = cardsOf(compose(new Set(), fixedRng()));
  const present = [...new Set(cards.map((c) => c.type).filter(unseen))];
  const fresh = new Set(cards.filter((c) => c.type === 'discover').map((c) => c.item.id));
  const rank = (t: CardType): number => {
    const own = cards.filter((c) => c.type === t);
    const tier = isGameType(t) ? 0 : own.some((c) => fresh.has(c.item.id)) ? 1 : 2;
    return tier * 2 + (isChoice(t) ? 1 : 0);
  };
  // Le tri garde l'ordre d'arrivée à égalité.
  const admitted = [...present].sort((a, b) => rank(a) - rank(b)).slice(0, INTRO_MAX);
  return compose(new Set(CARD_TYPES.filter((t) => unseen(t) && !admitted.includes(t))), rng);
}

/** Les cartes d'une séance composée et ce qu'il faut pour la finir : variété, jeux, ordre. */
interface Composed {
  p: Progress;
  today: Day | null;
  voice: boolean;
  rng: Rng;
  comp: Composer;
  /** Les sortes bloquées (« Nouveau jeu » de trop) : aucun jeu de ces sortes. */
  blocked: ReadonlySet<CardType>;
  dayCount: number;
  slots: Slot[];
  spare: Slot[];
  room: (slots: Slot[]) => boolean;
  fresh: Item[];
  /** La scène, les découvertes et les premiers exercices, dans l'ordre voulu. */
  lessonOrder: Card[];
  /** Le nombre de révisions avant la leçon. */
  warmFirst: number;
  startBy: number | null;
  keepReviews: number;
}

/**
 * Finit une séance : le jeu de paires du milieu, la variété des gestes (rebalance), le jeu final, puis l'ordre
 * (arrange). Rend les cartes et les cartes prévues par rôle.
 */
function finish(c: Composed): { cards: Card[]; balanced: Slot[]; arranged: Card[]; game: Card | null } {
  const mid = midGame(c.p, c.today, c.slots, c.fresh, c.rng, c.blocked);
  const balanced = rebalance(c.slots, {
    p: c.p,
    today: c.today,
    voice: c.voice,
    comp: c.comp,
    jouer: mid === null ? 0 : 1,
    midWords: new Set((mid?.group ?? []).map((i) => i.id)),
    spare: c.spare,
    room: c.room,
  });
  const game = finalGame(c.p, c.dayCount, balanced, mid, c.rng, c.blocked);
  const kept = new Set(balanced.map((s) => s.card));
  const role = (r: Role): Card[] => balanced.filter((s) => s.role === r).map((s) => s.card);
  const reviewCards = role('review');
  const order = initialOrder(
    reviewCards.slice(0, c.warmFirst),
    c.lessonOrder.filter((x) => kept.has(x)),
    shuffle([...reviewCards.slice(c.warmFirst), ...role('second'), ...role('extra'), ...role('practice')], c.rng),
    role('speak'),
    mid,
  );
  const arranged = arrangeOrDrop(order, { startBy: c.startBy, mids: mid ? [mid] : [] }, dropOrderFor(balanced, c.keepReviews));
  return { cards: game ? [...arranged, game] : arranged, balanced, arranged, game };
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
 * Rattrapage : selon les mots dus avant la séance (CATCH_UP), 6 à 14 révisions et 4 à 1 nouveautés (au plus 2 dès
 * DIFFICULT_SLOWDOWN mots qui résistent ; au-delà de 45 mots dus, une nouveauté un jour sur trois).
 * Contenu : les révisions (ceux qui résistent d'abord, puis les plus anciennes) ; la leçon en cours (sa scène si
 * elle n'est pas écoutée, les nouveautés deux par deux, chaque paire de découvertes suivie d'un premier exercice
 * guidé pour chacune, un second exercice pour les nouveautés et pour les éléments de la leçon déjà vus et pas encore
 * dus) ; jusqu'à 2 cartes comprendre, 2 fabriquer, 2 répondre ; au plus 2 cartes dire ; un jeu de paires au milieu ;
 * le jeu final quand assez d'autres mots existent (finalGame). Au plus INTRO_MAX « Nouveau jeu » (withIntroLimit).
 * Un élément vu pour la première fois aujourd'hui (dans cette séance ou une plus tôt) n'a jamais traduire, et
 * épeler seulement pour un mot court, en second exercice.
 * Borne : au plus DAILY_CAP cartes hors jeux ; on retire d'abord les seconds exercices, puis comprendre, fabriquer et
 * répondre jusqu'à une de chaque, puis une carte dire, puis des nouveautés (jamais sous 2), puis l'autre carte
 * dire, puis des révisions (jamais sous 4).
 * Variété (rebalance) : au plus 55 % de « choisir » parmi les exercices (65 % quand la plupart des éléments
 * résistent), et une carte « assembler » quand c'est possible.
 * Ordre : au plus WARMUP_FIRST révisions, puis la leçon ; le reste mêlé, les cartes dire réparties, le jeu de paires
 * au milieu ; jamais deux cartes de même sorte à la suite (hors découvertes, au plus DISCOVER_RUN à la suite), jamais
 * plus de 3 « choisir » à la suite ; le jeu final en dernier.
 * Programme fini et rien à revoir : révision libre non notée de 6 éléments appris tirés au hasard.
 * `voice` faux : la même chose sans écouter, épeler ni comprendre à l'oreille.
 */
function composeDaily(p: Progress, today: Day, rng: Rng, voice: boolean): Daily {
  return withIntroLimit(
    p,
    rng,
    (d) => d.plan.cards,
    (blocked, r) => composeDailyWith(p, today, r, voice, blocked),
  );
}

function composeDailyWith(p: Progress, today: Day, rng: Rng, voice: boolean, blocked: ReadonlySet<CardType>): Daily {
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

  const comp = new Composer(rng, blocked);
  const dayCount = dayRank(p, today);
  const slot =
    (role: Role) =>
    (c: Card | null): Slot[] =>
      c === null ? [] : [{ card: c, role }];
  const allowed = (item: Item): CardType[] => allowedFor(item, p.items[item.id], voice, today);
  // Les éléments qui n'ont que des « choisir » choisissent les premiers (traduire leur revient d'abord) ; les autres
  // prennent ensuite une sorte écrite. Les cartes gardent l'ordre des révisions.
  const onlyChoice = (item: Item): boolean => allowed(item).every(isChoice);
  const picked = new Map<string, Card | null>();
  for (const item of [...reviewItems.filter(onlyChoice), ...reviewItems.filter((i) => !onlyChoice(i))]) {
    picked.set(item.id, comp.exercise(item, allowed(item)));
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
    // Un mot court prend épeler ; une phrase, mot manquant ou remettre dans l'ordre, le moins présent des deux.
    ...fresh.flatMap((item) => slot('second')(comp.exercise(item, secondNew(item, voice), item.kind === 'word'))),
    ...seenInLesson.flatMap((item) => slot('second')(comp.exercise(item, allowed(item), true))),
  ];
  const practice = practiceCards(p, dayCount, rng, voice, blocked);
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
  // Comprendre, fabriquer, répondre en double : les « choisir » (comprendre, répondre) d'abord, fabriquer ensuite.
  const trimDoubles = (choicesFirst: boolean): void => {
    while (over()) {
      const victim = [...hbr]
        .reverse()
        .find((s) => hbr.filter((o) => o.card.type === s.card.type).length > 1 && (!choicesFirst || isChoice(s.card.type)));
      if (victim === undefined) return;
      hbr = drop(hbr, victim);
      spare.push(victim);
    }
  };
  trimDoubles(true);
  if (over() && speak.length > 1) {
    spare.push(...speak.slice(1));
    speak = speak.slice(0, 1);
  }
  // Une révision qui ne peut être que « choisir » attend la séance suivante plutôt qu'une seconde carte fabriquer.
  while (over() && reviews.length > MIN_REVIEWS) {
    const victim = [...reviews].reverse().find((s) => allowed(s.card.item).every(isChoice));
    if (victim === undefined) break;
    reviews = drop(reviews, victim);
  }
  trimDoubles(false);
  // Une carte dire reste tant qu'on peut retirer autre chose : c'est le seul geste « dire » de la séance.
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
  while (over() && reviews.length > MIN_REVIEWS) reviews = drop(reviews, reviews[reviews.length - 1]);
  if (over()) {
    spare.push(...speak);
    speak = [];
  }
  while (over() && hbr.length > 0) hbr = drop(hbr, hbr[hbr.length - 1]);
  // De la place rendue par une nouveauté retirée : une carte comprendre, fabriquer ou répondre revient.
  while (spare.some((x) => x.role === 'practice') && all().length < DAILY_CAP) {
    const back = spare.find((x) => x.role === 'practice')!;
    spare.splice(spare.indexOf(back), 1);
    comp.add(back.card);
    hbr = [...hbr, back];
  }

  const hasLesson = discover.length > 0;
  const done = finish({
    p,
    today,
    voice,
    rng,
    comp,
    blocked,
    dayCount,
    slots: all(),
    spare,
    room: (slots) => slots.length < DAILY_CAP,
    fresh,
    lessonOrder: [
      ...sceneSlots.map((s) => s.card),
      ...pairedLesson(
        discover.map((s) => s.card),
        first.map((s) => s.card),
        rng,
      ),
    ],
    warmFirst: WARMUP_FIRST,
    startBy: hasLesson ? WARMUP_FIRST : null,
    keepReviews: 4,
  });
  const reviewCards = new Set(done.balanced.filter((s) => s.role === 'review').map((s) => s.card));
  const freshCount = done.arranged.filter((c) => c.type === 'discover').length;
  return {
    plan: {
      kind,
      scored: kind === 'daily',
      lessonId: freshCount > 0 && lesson ? lesson.id : null,
      cards: done.cards,
    },
    reviews: done.arranged.filter((c) => reviewCards.has(c)).length,
    fresh: freshCount,
    scene: done.arranged.some((c) => c.type === 'scene'),
    game: done.cards.some((c) => isGameType(c.type)),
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
  /** Vrai si la séance a un jeu (au milieu ou à la fin). */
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

/**
 * L'annonce de la séance du jour : les mêmes nombres que la séance que planDaily compose ; `voice` faux, ceux de sa
 * version sans voix anglaise (celle que withoutListen rend).
 */
export function previewDaily(p: Progress, today: Day, voice = true): DailyPreview {
  const d = composeDaily(p, today, fixedRng(), voice);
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
 * (jamais deux de même sorte, jamais plus de 3 « choisir » à la suite), en retirant au besoin des cartes « choisir »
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
  // Le jeu final reste en dernier ; les jeux du milieu sont rangés avec les autres cartes.
  const games = cards.slice(cards.length - trailingGames(cards));
  const others = cards.slice(0, cards.length - games.length);
  const mids = others.filter((c) => isGameType(c.type));
  const start = lessonStart(plan.cards);
  const drops = (list: Card[]): Card[] => list.filter((c) => replaced.has(c) && isChoice(c.type)).reverse();
  return { ...rest, cards: [...arrangeOrDrop(others, { startBy: start ? plan.cards.indexOf(start) : null, mids }, drops), ...games] };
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
 * éléments DISCOVER_RUN par DISCOVER_RUN, chaque groupe de découvertes suivi d'un premier exercice guidé pour chacun ;
 * puis un second exercice pour chacun, comprendre, fabriquer, répondre (jusqu'à 2 de chaque), les cartes dire, un jeu
 * de paires au milieu et le jeu final, avec les mêmes règles de variété que la séance du jour, sans borne. Une leçon
 * déjà faite se refait sans la scène, non notée. `today` donne le rang du jour (phrases à tour de rôle) et les
 * éléments vus pour la première fois aujourd'hui ; sans lui, le jour après le dernier venu. Au plus INTRO_MAX
 * « Nouveau jeu ».
 */
export function planLesson(p: Progress, lessonId: string, rng: Rng, today: Day | null = null): SessionPlan {
  const lesson = allLessons().find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`Leçon inconnue : ${lessonId}`);
  const done = p.lessonsDone.includes(lessonId);
  if (!done && currentLesson(p)?.id !== lessonId) {
    throw new Error(`Leçon pas encore ouverte : ${lessonId}`);
  }
  const compose = (voice: boolean): Card[] =>
    withIntroLimit(
      p,
      rng,
      (cards) => cards,
      (blocked, r) => composeLesson(p, lesson, r, today, voice, blocked),
    );
  const plan: SessionPlan = { kind: 'lesson', scored: !done, lessonId, cards: compose(true) };
  return { ...plan, voiceless: compose(false) };
}

function composeLesson(p: Progress, lesson: Lesson, rng: Rng, today: Day | null, voice: boolean, blocked: ReadonlySet<CardType>): Card[] {
  const comp = new Composer(rng, blocked);
  const state = (item: Item): ItemState | undefined => p.items[item.id];
  const scene = sceneOf(lesson.id);
  const unseen = lesson.items.some((item) => state(item) === undefined);
  const slots: Slot[] = scene && unseen && !p.scenesHeard.includes(scene.id) ? [{ card: comp.add(sceneCard(scene)), role: 'scene' }] : [];
  const lessonPart: Card[] = slots.map((s) => s.card);
  for (let i = 0; i < lesson.items.length; i += DISCOVER_RUN) {
    const group = lesson.items.slice(i, i + DISCOVER_RUN);
    const discover = group.map((item) => comp.add(card('discover', item, rng)));
    // Un élément déjà vu reçoit un exercice guidé que ses règles permettent, sinon un autre qu'elles permettent.
    const firsts = group.flatMap((item) => {
      const s = state(item);
      if (s === undefined) return comp.exercise(item, firstNew(voice)) ?? [];
      const allowed = allowedFor(item, s, voice, today);
      const guidedOnes = allowed.filter((t) => FIRST_NEW.includes(t) && !blocked.has(t));
      return comp.exercise(item, guidedOnes.length > 0 ? guidedOnes : allowed) ?? [];
    });
    slots.push(...discover.map((c): Slot => ({ card: c, role: 'discover' })), ...firsts.map((c): Slot => ({ card: c, role: 'first' })));
    lessonPart.push(...pairedLesson(discover, firsts, rng));
  }
  const second = lesson.items.flatMap((item): Slot[] => {
    const s = state(item);
    const c = comp.exercise(item, s ? allowedFor(item, s, voice, today) : secondNew(item, voice), true);
    return c === null ? [] : [{ card: c, role: 'second' }];
  });
  const dayCount = dayRank(p, today);
  const practice = practiceCards(p, dayCount, rng, voice, blocked);
  const hbr = [...practice.hear, ...practice.build, ...practice.reply].map((c): Slot => ({ card: comp.add(c), role: 'practice' }));
  const speak = speakCards(p, lesson.items, rng).map((c): Slot => ({ card: c, role: 'speak' }));
  return finish({
    p,
    today,
    voice,
    rng,
    comp,
    blocked,
    dayCount,
    slots: [...slots, ...second, ...hbr, ...speak],
    spare: [],
    room: () => true,
    fresh: lesson.items.filter((item) => state(item) === undefined),
    lessonOrder: lessonPart,
    warmFirst: 0,
    startBy: 0,
    keepReviews: Infinity,
  }).cards;
}

/** Au plus MID_GAMES jeux de paires dans la séance « revoir les mots qui résistent », un par MEMORY_PAIRS mots. */
const MID_GAMES = 2;

/**
 * Revoir les mots qui résistent : au plus DIFFICULT_MAX éléments qui ont résisté (ceux qui ont le plus d'erreurs
 * d'abord, puis l'ordre du programme). Chacun reçoit un exercice guidé (reconnaître, vrai ou faux, écouter, mot
 * manquant pour une phrase), puis une carte d'un autre geste quand il en a une : épeler un mot court, remettre une
 * phrase dans l'ordre ; et des jeux de paires cachées au milieu sur ces mots (un par 4 mots qui y tiennent, au plus
 * MID_GAMES ; d'abord les mots qui n'ont pas d'autre geste). Rangés comme une séance du jour : jamais deux cartes de
 * même sorte à la suite, jamais plus de 3 « choisir » à la suite. La part de « choisir » n'a pas de limite (chaque mot
 * garde sa carte guidée), mais chaque mot qui peut changer de geste en change. Quand aucun arrangement ne tient, les
 * mots qui ont le moins résisté attendent, un par un ; aucun mot retenu n'est laissé sans carte. Une séance en plus
 * (`extra`), notée ; vide s'il n'y a aucun mot qui résiste. Au plus INTRO_MAX « Nouveau jeu ».
 */
export function planDifficult(p: Progress, rng: Rng): SessionPlan {
  const items = allLessons()
    .flatMap((l) => l.items)
    .filter((item) => p.items[item.id] !== undefined && isDifficult(p.items[item.id]))
    .map((item, order) => ({ item, order, misses: p.items[item.id].misses }))
    .sort((a, b) => b.misses - a.misses || a.order - b.order)
    .slice(0, DIFFICULT_MAX)
    .map((x) => x.item);
  const compose = (voice: boolean): Card[] =>
    withIntroLimit(
      p,
      rng,
      (cards) => cards,
      (blocked, r) => composeDifficult(p, items, r, voice, blocked),
    );
  const plan: SessionPlan = { kind: 'extra', scored: true, lessonId: null, cards: compose(true) };
  return items.length === 0 ? plan : { ...plan, voiceless: compose(false) };
}

function composeDifficult(p: Progress, items: Item[], rng: Rng, voice: boolean, blocked: ReadonlySet<CardType>): Card[] {
  for (let n = items.length; n > 0; n--) {
    for (const wide of [false, true]) {
      const cards = difficultCards(p, items.slice(0, n), rng, voice, blocked, wide);
      if (cards !== null) return cards;
    }
  }
  return [];
}

/**
 * La séance « revoir les mots qui résistent » sur ces éléments ; null si aucun arrangement ne tient. `wide` : quand
 * les sortes guidées sont trop peu nombreuses pour ne jamais coller deux cartes de même sorte (sans voix, dernier
 * exercice écarté), traduire est permis aussi.
 */
function difficultCards(
  p: Progress,
  items: Item[],
  rng: Rng,
  voice: boolean,
  blocked: ReadonlySet<CardType>,
  wide: boolean,
): Card[] | null {
  const comp = new Composer(rng, blocked);
  const last = (item: Item): CardType | null => p.items[item.id].last;
  // Guidé, jamais le dernier exercice ; à défaut (rien de guidé possible) un autre « choisir » que ses règles permettent.
  const firstPool = (item: Item): CardType[] => {
    const ok = (t: CardType): boolean => t !== last(item) && !blocked.has(t);
    const g = guided(item).filter((t) => (voice || !NEEDS_VOICE.includes(t)) && ok(t));
    const more = wide ? candidates(item, voice).filter((t) => t === 'translate' && ok(t)) : [];
    return g.length > 0 ? [...g, ...more] : candidates(item, voice).filter((t) => isChoice(t) && ok(t));
  };
  const guidedCards = items.flatMap((item) => comp.exercise(item, firstPool(item)) ?? []);
  const assemble = items.flatMap((item) => {
    const pool = assembleFor(item, p.items[item.id], voice, null);
    return pool.length > 0 ? (comp.exercise(item, pool) ?? []) : [];
  });
  const games: Card[] = [];
  if (!blocked.has('memory')) {
    const other = new Set(assemble.map((c) => c.item.id));
    const words = gameGroup(
      [items.filter((i) => !other.has(i.id)), items.filter((i) => other.has(i.id))],
      rng,
    );
    for (let k = 0; k < Math.min(MID_GAMES, Math.floor(words.length / MEMORY_PAIRS)); k++) {
      const chosen = words.slice(k * MEMORY_PAIRS, (k + 1) * MEMORY_PAIRS);
      games.push({ type: 'memory', item: chosen[0], choices: [], group: chosen });
    }
  }
  // Les cartes guidées d'abord, les autres gestes ensuite, les jeux au milieu.
  const order = [...guidedCards, ...assemble];
  games.forEach((g, k) => order.splice(Math.floor((order.length * (k + 1)) / (games.length + 1)) + k, 0, g));
  return arrange(order, { startBy: null, mids: games });
}

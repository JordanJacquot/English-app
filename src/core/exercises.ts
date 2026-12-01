import type { Item } from '../content/types';
import { THEMES, allLessons, lessonOf, tokens } from '../content';
import { shuffle, type Rng } from './choices';
import type { Progress } from './progress';
import type { Card, CardType } from './session';

/** Les cartes qui ne comptent jamais dans la note d'un élément. */
export const UNSCORED: readonly CardType[] = ['discover', 'speak', 'match', 'memory'];

/** Les exercices présentés par un court écran « Nouveau jeu » la première fois. */
export const INTRO_TYPES: readonly string[] = ['truefalse', 'gap', 'spell', 'match', 'memory', 'dialogue'];

/**
 * Les nouveaux types de carte que les séances peuvent produire. Un type n'y entre que quand son écran existe ;
 * tant qu'il n'y est pas, la séance garde la carte d'avant.
 */
export const ENABLED_TYPES: readonly CardType[] = ['truefalse', 'gap', 'spell', 'match', 'memory'];

export const MATCH_PAIRS = 5,
  MEMORY_PAIRS = 4,
  MATCH_UNLOCK = 12,
  MEMORY_UNLOCK = 8;

/** Longueur maximale d'un mot anglais ou de sa traduction dans un jeu, pour tenir sur un téléphone. */
const GAME_TEXT_MAX = 16;

const SPELL_MIN = 3,
  SPELL_MAX = 10;

const ALPHABET = [...'abcdefghijklmnopqrstuvwxyz'];

const norm = (text: string): string => text.trim().toLowerCase();

/** Un élément de la liste, au hasard. */
function pick<T>(list: readonly T[], rng: Rng): T {
  return list[Math.floor(rng() * list.length)];
}

/** Le mot sans la ponctuation qui l'entoure (l'apostrophe intérieure reste : don't, o'clock). */
function bare(word: string): string {
  return word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/**
 * Les noms propres, par famille : ils gardent toujours leur majuscule. Les jours et les mois, `I`, et les pays,
 * villes, nationalités ou langues présents dans le contenu (thèmes et conversations).
 */
export const PROPER_NAMES: Readonly<Record<string, readonly string[]>> = {
  day: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  month: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  pronoun: ['I'],
  place: ['France', 'London'],
  nationality: ['French', 'English'],
};

/**
 * Les paires de mots qu'on confond (sens proche), en minuscules : jamais proposés l'un contre l'autre, ni dans le
 * mot manquant ni dans vrai ou faux.
 */
export const CONFUSABLE: readonly (readonly [string, string])[] = [
  ['like', 'love'],
  ['ok', 'yes'],
  ['mean', 'say'],
  ['sorry', 'excuse me'],
];

const programItems = (): Item[] => allLessons().flatMap((l) => l.items);
const programWords = (): Item[] => programItems().filter((i) => i.kind === 'word');

/** L'anglais comparé aux paires : minuscules, sans ponctuation autour (« OK » donne « ok »). */
const pairKey = (en: string): string => norm(bare(en));

function confusable(a: string, b: string): boolean {
  const [x, y] = [pairKey(a), pairKey(b)];
  return CONFUSABLE.some(([p, q]) => (p === x && q === y) || (p === y && q === x));
}

/** La famille d'un nom propre, ou null pour un mot ordinaire. */
function properFamily(word: string): string | null {
  const w = norm(word);
  for (const [family, names] of Object.entries(PROPER_NAMES)) if (names.some((n) => norm(n) === w)) return family;
  return null;
}

/** Les mots d'un texte français : minuscules, sans accents, sans ponctuation. */
function frenchWords(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '');
}

/**
 * Vrai si le français `fr` d'un mauvais choix se lit dans la traduction : lui tout entier, ou l'un de ses mots de
 * plus de trois lettres (« Dire » dans « Qu'est-ce que ça veut dire ? »).
 */
function frenchClash(fr: string, translation: string[]): boolean {
  const words = frenchWords(fr);
  if (words.length > 0 && ` ${translation.join(' ')} `.includes(` ${words.join(' ')} `)) return true;
  return words.some((w) => w.length > 3 && translation.includes(w));
}

/**
 * Juste une fois sur deux : la traduction de l'élément, sinon celle d'un autre élément de la même leçon et de la
 * même sorte, jamais de même sens (même français ou même anglais, comme pour les choix multiples), jamais le
 * partenaire d'une paire de CONFUSABLE.
 * `choices` contient le seul français montré.
 */
export function trueFalseCard(item: Item, rng: Rng): Card {
  const others = (lessonOf(item.id)?.items ?? []).filter(
    (o) =>
      o.kind === item.kind &&
      norm(o.fr) !== norm(item.fr) &&
      norm(o.en) !== norm(item.en) &&
      !confusable(o.en, item.en),
  );
  const right = rng() < 0.5;
  const shown = right || others.length === 0 ? item.fr : pick(others, rng).fr;
  return { type: 'truefalse', item, choices: [shown] };
}

export function isTrueFalseRight(card: Card, saysTrue: boolean): boolean {
  const isTrue = norm(card.choices[0] ?? '') === norm(card.item.fr);
  return saysTrue === isTrue;
}

/**
 * Les rangs, dans `tokens(item)`, des mots qu'on peut retirer d'une phrase : un mot égal (sans ponctuation ni
 * casse) à l'anglais d'un mot du programme, présent une seule fois dans la phrase.
 */
export function gapCandidates(item: Item): number[] {
  if (item.kind !== 'phrase') return [];
  const known = new Set(programWords().map((w) => norm(w.en)));
  const words = tokens(item).map((t) => norm(bare(t)));
  const out: number[] = [];
  words.forEach((w, i) => {
    if (w !== '' && known.has(w) && words.indexOf(w) === words.lastIndexOf(w)) out.push(i);
  });
  return out;
}

const startsUpper = (w: string): boolean => w[0] !== w[0].toLowerCase();

/** Un mauvais choix possible pour un trou : sa clé (sans casse) et le mot tel qu'il sera montré. */
interface GapOption {
  key: string;
  shown: string;
}

/**
 * Les mauvais choix permis pour le trou au rang `gapIndex`, par réserve dans l'ordre de préférence (la leçon, le
 * thème, tout le programme). Ne dépend pas du hasard.
 */
function gapOptions(item: Item, gapIndex: number): GapOption[][] {
  const answer = bare(tokens(item)[gapIndex]);
  const family = properFamily(answer);
  const upper = startsUpper(answer);
  const inPhrase = new Set(tokens(item).map((t) => norm(bare(t))));
  const translation = frenchWords(item.fr);
  const sameMeaning = new Set(
    programWords()
      .filter((w) => norm(w.en) === norm(answer))
      .map((w) => norm(w.fr)),
  );
  const lesson = lessonOf(item.id);
  const theme = THEMES.find((t) => t.id === lesson?.themeId);
  const pools: Item[][] = [lesson?.items ?? [], theme?.lessons.flatMap((l) => l.items) ?? [], programItems()];

  return pools.map((pool) =>
    pool.flatMap((other): GapOption[] => {
      if (other.kind !== 'word') return [];
      const word = bare(other.en);
      const key = norm(word);
      if (word === '' || word.includes(' ') || key === norm(answer) || inPhrase.has(key)) return [];
      if (sameMeaning.has(norm(other.fr)) || frenchClash(other.fr, translation) || confusable(word, answer)) return [];
      // Un nom propre seulement contre un nom propre de sa famille, toujours avec sa majuscule.
      const otherFamily = properFamily(word);
      if (otherFamily !== family) return [];
      if (family !== null) return [{ key, shown: word }];
      // Un mot ordinaire prend la casse de la première lettre du mot attendu, pour que la casse ne trahisse rien.
      if (word.slice(1) !== word.slice(1).toLowerCase()) return upper ? [{ key, shown: word }] : [];
      return [{ key, shown: (upper ? word[0].toUpperCase() : word[0].toLowerCase()) + word.slice(1) }];
    }),
  );
}

/**
 * Une phrase avec un trou et trois mots au choix, dont le bon. Le trou est tiré parmi les `gapCandidates` qui ont
 * au moins deux mauvais choix permis. Un mauvais choix est un mot seul du programme, absent de la phrase, jamais de
 * même sens que le mot attendu, jamais lisible dans la traduction de la phrase, jamais son partenaire dans
 * CONFUSABLE ; il vient de la même leçon, puis du même thème, puis de tout le programme. Un mot ordinaire prend la
 * majuscule du mot attendu ; un nom propre n'est proposé que contre un nom propre de sa famille (jours avec jours).
 * null si aucun trou ne peut être rempli ainsi.
 */
export function gapCard(item: Item, rng: Rng): Card | null {
  const viable = gapCandidates(item)
    .map((gapIndex) => ({ gapIndex, pools: gapOptions(item, gapIndex) }))
    .filter(({ pools }) => new Set(pools.flat().map((o) => o.key)).size >= 2);
  if (viable.length === 0) return null;
  const { gapIndex, pools } = pick(viable, rng);
  const answer = bare(tokens(item)[gapIndex]);

  const taken = new Set([norm(answer)]);
  const wrong: string[] = [];
  for (const pool of pools) {
    for (const option of shuffle(pool, rng)) {
      if (wrong.length === 2) break;
      if (taken.has(option.key)) continue;
      taken.add(option.key);
      wrong.push(option.shown);
    }
  }
  return { type: 'gap', item, choices: shuffle([answer, ...wrong], rng), gapIndex };
}

/** Le mot attendu dans le trou, tel qu'écrit dans la phrase, sans sa ponctuation. */
export function gapAnswer(card: Card): string {
  return bare(tokens(card.item)[card.gapIndex ?? 0] ?? '');
}

/** Les lettres attendues, en minuscules et dans l'ordre (espaces et apostrophes déjà placés). */
export function spellTarget(item: Item): string[] {
  return [...item.en.toLowerCase()].filter((c) => c >= 'a' && c <= 'z');
}

/** Un mot de 3 à 10 lettres, fait seulement de lettres, d'espaces et d'apostrophes. */
export function canSpell(item: Item): boolean {
  if (item.kind !== 'word' || !/^[A-Za-z' ]+$/.test(item.en)) return false;
  const n = spellTarget(item).length;
  return n >= SPELL_MIN && n <= SPELL_MAX;
}

/** `choices` : les lettres du mot et 2 lettres absentes du mot, mélangées. */
export function spellCard(item: Item, rng: Rng): Card {
  const target = spellTarget(item);
  const extras = shuffle(
    ALPHABET.filter((c) => !target.includes(c)),
    rng,
  ).slice(0, 2);
  return { type: 'spell', item, choices: shuffle([...target, ...extras], rng) };
}

/**
 * Le jeu du jour, non noté : paires cachées dès MEMORY_UNLOCK éléments appris, relier dès MATCH_UNLOCK ; quand les
 * deux sont ouverts, relier les jours où `dayCount` est impair. Les mots viennent d'abord de `preferred` (les
 * éléments de la séance), puis au hasard parmi les appris ; des mots courts seulement, sans deux anglais ni deux
 * français pareils. Si le jeu choisi n'a pas assez de mots, l'autre jeu ouvert est essayé ; sinon null.
 * `item` est le premier mot du jeu, `group` tous ses mots. `allowed` : les jeux permis (par défaut les deux) ; un
 * jeu non permis n'est jamais rendu, l'autre est essayé à sa place.
 */
export function gameCard(
  p: Progress,
  preferred: Item[],
  dayCount: number,
  rng: Rng,
  allowed: readonly CardType[] = ['match', 'memory'],
): Card | null {
  const learned = programItems().filter((i) => p.items[i.id] !== undefined);
  const open: { type: CardType; size: number }[] = [];
  if (learned.length >= MATCH_UNLOCK && allowed.includes('match')) open.push({ type: 'match', size: MATCH_PAIRS });
  if (learned.length >= MEMORY_UNLOCK && allowed.includes('memory')) open.push({ type: 'memory', size: MEMORY_PAIRS });
  if (open.length === 0) return null;
  if (open.length === 2 && dayCount % 2 === 0) open.reverse();

  const fits = (i: Item): boolean =>
    i.kind === 'word' && i.en.length <= GAME_TEXT_MAX && i.fr.length <= GAME_TEXT_MAX;
  const group: Item[] = [];
  const seen = new Set<string>();
  for (const i of [...shuffle(preferred.filter(fits), rng), ...shuffle(learned.filter(fits), rng)]) {
    const keys = [`id:${i.id}`, `en:${norm(i.en)}`, `fr:${norm(i.fr)}`];
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    group.push(i);
  }

  for (const { type, size } of open) {
    if (group.length >= size) {
      const chosen = group.slice(0, size);
      return { type, item: chosen[0], choices: [], group: chosen };
    }
  }
  return null;
}

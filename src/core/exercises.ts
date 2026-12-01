import type { Item } from '../content/types';
import { THEMES, allLessons, lessonOf, tokens } from '../content';
import { PATTERNS, sentence } from '../content/patterns';
import type { Pattern } from '../content/patterns/types';
import type { Dialogue } from '../content/dialogues/types';
import { shuffle, type Rng } from './choices';
import type { Progress } from './progress';
import type { Card, CardType } from './session';

/** Les cartes qui ne comptent jamais dans la note d'un élément. */
export const UNSCORED: readonly CardType[] = ['discover', 'speak', 'match', 'memory'];

/** Les exercices présentés par un court écran « Nouveau jeu » la première fois. */
export const INTRO_TYPES: readonly string[] = [
  'truefalse',
  'gap',
  'spell',
  'match',
  'memory',
  'dialogue',
  'hear',
  'build',
  'reply',
];

/** Les paires de chaque jeu, et le nombre de mots utilisables (vus ou découverts dans la séance) qui l'ouvre. */
export const MATCH_PAIRS = 5,
  MEMORY_PAIRS = 4,
  MATCH_UNLOCK = 5,
  MEMORY_UNLOCK = 4;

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
 * villes, nationalités, langues et prénoms présents dans le contenu (thèmes, conversations et phrases modèles).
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
  place: ['France', 'London', 'Paris', 'Lyon'],
  person: ['Anna'],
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
 * Les mots qu'un jeu peut prendre, par réserves dans l'ordre de préférence (chaque réserve mélangée) : des mots
 * courts seulement (anglais et français d'au plus GAME_TEXT_MAX lettres), sans deux anglais ni deux français pareils.
 */
export function gameGroup(tiers: readonly Item[][], rng: Rng): Item[] {
  const fits = (i: Item): boolean =>
    i.kind === 'word' && i.en.length <= GAME_TEXT_MAX && i.fr.length <= GAME_TEXT_MAX;
  const group: Item[] = [];
  const seen = new Set<string>();
  for (const tier of tiers) {
    for (const i of shuffle(tier.filter(fits), rng)) {
      const keys = [`id:${i.id}`, `en:${norm(i.en)}`, `fr:${norm(i.fr)}`];
      if (keys.some((k) => seen.has(k))) continue;
      keys.forEach((k) => seen.add(k));
      group.push(i);
    }
  }
  return group;
}

/**
 * Le jeu du jour, non noté. Ses mots viennent d'abord de `preferred` (les éléments de la séance, ceux qu'elle y
 * découvre compris), puis au hasard parmi les appris ; des mots courts seulement, sans deux anglais ni deux
 * français pareils. Paires cachées dès MEMORY_UNLOCK mots ainsi utilisables, relier dès MATCH_UNLOCK ; quand les
 * deux sont ouverts, relier les jours où `dayCount` est impair. `item` est le premier mot du jeu, `group` tous ses
 * mots. `allowed` : les jeux permis (par défaut les deux) ; un jeu non permis n'est jamais rendu, l'autre est
 * essayé à sa place ; null si aucun ne peut être rempli.
 */
export function gameCard(
  p: Progress,
  preferred: Item[],
  dayCount: number,
  rng: Rng,
  allowed: readonly CardType[] = ['match', 'memory'],
): Card | null {
  const learned = programItems().filter((i) => p.items[i.id] !== undefined);
  const group = gameGroup([preferred, learned], rng);

  const open: { type: CardType; size: number }[] = [];
  if (group.length >= MATCH_UNLOCK && allowed.includes('match')) open.push({ type: 'match', size: MATCH_PAIRS });
  if (group.length >= MEMORY_UNLOCK && allowed.includes('memory')) open.push({ type: 'memory', size: MEMORY_PAIRS });
  if (open.length === 2 && dayCount % 2 === 0) open.reverse();
  for (const { type, size } of open) {
    if (group.length >= size) {
      const chosen = group.slice(0, size);
      return { type, item: chosen[0], choices: [], group: chosen };
    }
  }
  return null;
}

/** Le nombre de morceaux qu'un modèle doit avoir pour comprendre à l'oreille : la bonne phrase et deux autres. */
const HEAR_MIN_FILLERS = 3;

/** Le nombre d'étiquettes en trop de fabriquer la phrase. */
const BUILD_EXTRAS = 2;

/** Un élément fabriqué pour une carte, absent du programme : il ne reçoit jamais de niveau. */
function madeItem(id: string, en: string, fr: string): Item {
  return { id, en, fr, say: '', kind: 'phrase' };
}

/** La carte d'une phrase du modèle : le morceau au rang `index`, la phrase entière en `sentence` et en élément. */
function patternCard(type: CardType, p: Pattern, index: number, choices: string[]): Card {
  const s = sentence(p, p.fillers[index]);
  return { type, item: madeItem(`${p.id}#${index}`, s.en, s.fr), choices, sentence: s };
}

/** Vrai si le modèle donne une carte comprendre : au moins 3 morceaux, avec au moins 3 phrases françaises différentes. */
export function canHear(p: Pattern): boolean {
  return new Set(p.fillers.map((f) => norm(sentence(p, f).fr))).size >= HEAR_MIN_FILLERS;
}

/**
 * Comprendre à l'oreille : une phrase du modèle, tirée au hasard ; `choices`, son français et celui de deux autres
 * morceaux du même modèle (3 français différents), mélangés. Le modèle doit vérifier canHear.
 */
export function hearCard(p: Pattern, rng: Rng): Card {
  return hearCardAt(p, Math.floor(rng() * p.fillers.length), rng);
}

/** Comprendre à l'oreille la phrase du morceau au rang `index`, comme hearCard. */
export function hearCardAt(p: Pattern, index: number, rng: Rng): Card {
  if (!canHear(p)) throw new Error(`Modèle sans assez de phrases différentes : ${p.id}`);
  const right = sentence(p, p.fillers[index]).fr;
  const taken = new Set([norm(right)]);
  const wrong: string[] = [];
  const others = p.fillers.filter((_, j) => j !== index);
  for (const f of shuffle(others, rng)) {
    if (wrong.length === HEAR_MIN_FILLERS - 1) break;
    const fr = sentence(p, f).fr;
    if (taken.has(norm(fr))) continue;
    taken.add(norm(fr));
    wrong.push(fr);
  }
  return patternCard('hear', p, index, shuffle([right, ...wrong], rng));
}

/**
 * Une étiquette de fabriquer la phrase, présentée comme toutes les autres pour que rien ne trahisse le premier ni le
 * dernier mot : sans la ponctuation qui l'entoure, en minuscules sauf « I » (et I'm, I'd...) et les noms propres
 * de PROPER_NAMES.
 */
export function buildTile(word: string): string {
  const w = bare(word);
  if (w === 'I' || w.startsWith("I'") || properFamily(w) !== null) return w;
  return w.toLowerCase();
}

/** Les mots d'une phrase comparés comme des étiquettes : sans ponctuation autour, sans casse. */
const sentenceKey = (words: readonly string[]): string =>
  words
    .map((w) => norm(bare(w)))
    .filter((w) => w !== '')
    .join(' ');

/** Les étiquettes attendues de fabriquer la phrase, dans l'ordre et telles qu'elles sont proposées. */
export function buildTarget(card: Card): string[] {
  return (card.sentence?.en ?? '')
    .split(' ')
    .filter((w) => w !== '')
    .map(buildTile);
}

/** Les mots en trop possibles, par réserve : les autres morceaux du modèle, puis les mots seuls de sa leçon. */
function buildPools(p: Pattern, index: number): string[][] {
  const fromPattern = p.fillers.filter((_, j) => j !== index).flatMap((f) => f.en.split(' ').map(bare));
  const fromLesson = (allLessons().find((l) => l.id === p.lessonId)?.items ?? [])
    .map((i) => bare(i.en))
    .filter((w) => !w.includes(' '));
  return [fromPattern, fromLesson];
}

/** Les clés des mots de la phrase du morceau `index`. */
const sentenceWords = (p: Pattern, index: number): Set<string> =>
  new Set(
    sentence(p, p.fillers[index])
      .en.split(' ')
      .map((w) => norm(bare(w))),
  );

/** Vrai si la phrase du morceau `index` a assez de mots en trop possibles pour une carte fabriquer. */
export function canBuildAt(p: Pattern, index: number): boolean {
  const taken = sentenceWords(p, index);
  const extras = new Set(
    buildPools(p, index)
      .flat()
      .map(norm)
      .filter((w) => w !== '' && !taken.has(w)),
  );
  return extras.size >= BUILD_EXTRAS;
}

/**
 * Fabriquer la phrase : une phrase du modèle, tirée au hasard ; `choices`, ses mots et 2 mots en trop, mélangés,
 * tous présentés par buildTile. Les mots en trop sont absents de la phrase : d'abord des mots des autres morceaux
 * du même modèle, puis, s'il en manque, des mots seuls de la leçon du modèle. `sentence` garde la phrase entière,
 * avec sa majuscule et sa ponctuation.
 */
export function buildCard(p: Pattern, rng: Rng): Card {
  return buildCardAt(p, Math.floor(rng() * p.fillers.length), rng);
}

/** Fabriquer la phrase du morceau au rang `index` du modèle, comme buildCard ; la phrase doit vérifier canBuildAt. */
export function buildCardAt(p: Pattern, index: number, rng: Rng): Card {
  if (!canBuildAt(p, index)) throw new Error(`Pas assez de mots en trop : ${p.id}`);
  const target = sentence(p, p.fillers[index]).en.split(' ');
  const taken = sentenceWords(p, index);
  const extras: string[] = [];
  for (const pool of buildPools(p, index)) {
    for (const word of shuffle(pool, rng)) {
      if (extras.length === BUILD_EXTRAS) break;
      if (word === '' || taken.has(norm(word))) continue;
      taken.add(norm(word));
      extras.push(word);
    }
  }
  return patternCard('build', p, index, shuffle([...target, ...extras].map(buildTile), rng));
}

/**
 * Vrai si les étiquettes choisies forment la phrase attendue, sans compter la casse ni la ponctuation. La phrase
 * d'un autre morceau du même modèle n'est jamais juste : le français montré est celui d'un seul morceau.
 */
export function isBuildRight(card: Card, chosen: string[]): boolean {
  const key = sentenceKey(chosen);
  if (key !== sentenceKey(buildTarget(card))) return false;
  const [patternId, rank] = card.item.id.split('#');
  const p = PATTERNS.find((x) => x.id === patternId);
  if (p === undefined) return true;
  return !p.fillers.some((f, j) => j !== Number(rank) && sentenceKey(sentence(p, f).en.split(' ')) === key);
}
/** Les rangs des répliques à dire qu'on peut proposer dans répondre : celles qui suivent une réplique de l'autre. */
export function replyTurns(d: Dialogue): number[] {
  const out: number[] = [];
  d.turns.forEach((t, k) => {
    if (t.who === 'you' && t.wrong !== undefined && k > 0 && d.turns[k - 1].who === 'other') out.push(k);
  });
  return out;
}

/**
 * Répondre : la réplique de l'autre personne en `sentence`, et en `choices` la bonne réplique du tour `turn` et ses
 * deux mauvaises, mélangées. `turn` doit être un rang de `replyTurns(d)`.
 */
export function replyCard(d: Dialogue, turn: number, rng: Rng): Card {
  if (!replyTurns(d).includes(turn)) throw new Error(`Réplique impossible : ${d.id} ${turn}`);
  const t = d.turns[turn];
  const before = d.turns[turn - 1];
  return {
    type: 'reply',
    item: madeItem(`${d.id}#${turn}`, t.en, t.fr),
    choices: shuffle([t.en, ...(t.wrong ?? [])], rng),
    sentence: { en: before.en, fr: before.fr },
    dialogueId: d.id,
    turn,
  };
}

/** La bonne réplique d'une carte répondre. */
export function replyRight(card: Card): string {
  return card.item.en;
}

/** Écouter la scène, sans choix : l'élément fabriqué porte l'identifiant et le titre de la scène. */
export function sceneCard(d: Dialogue): Card {
  return { type: 'scene', item: madeItem(d.id, d.title, d.title), choices: [], dialogueId: d.id };
}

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
export const ENABLED_TYPES: readonly CardType[] = ['truefalse', 'gap', 'spell'];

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

const programItems = (): Item[] => allLessons().flatMap((l) => l.items);
const programWords = (): Item[] => programItems().filter((i) => i.kind === 'word');

/**
 * Juste une fois sur deux : la traduction de l'élément, sinon celle d'un autre élément de la même leçon et de la
 * même sorte, jamais de même sens (même français ou même anglais, comme pour les choix multiples).
 * `choices` contient le seul français montré.
 */
export function trueFalseCard(item: Item, rng: Rng): Card {
  const others = (lessonOf(item.id)?.items ?? []).filter(
    (o) => o.kind === item.kind && norm(o.fr) !== norm(item.fr) && norm(o.en) !== norm(item.en),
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

/** Les mots qui gardent leur majuscule au milieu d'une phrase du programme (I, les noms de pays, de langues...). */
function properNames(): Set<string> {
  const out = new Set(['i']);
  for (const item of programItems()) {
    if (item.kind !== 'phrase') continue;
    for (const t of tokens(item).slice(1)) {
      const w = bare(t);
      if (w !== '' && w[0] !== w[0].toLowerCase()) out.add(norm(w));
    }
  }
  return out;
}

const startsUpper = (w: string): boolean => w[0] !== w[0].toLowerCase();

/**
 * Une phrase avec un trou et trois mots au choix, dont le bon. Le trou est tiré parmi `gapCandidates`. Les deux
 * autres mots sont des mots seuls du programme, absents de la phrase, jamais de même sens que le mot attendu, pris
 * dans la même leçon, puis le même thème, puis tout le programme. Ils prennent la majuscule du mot attendu, pour que
 * la casse ne trahisse pas la réponse ; un nom propre n'est jamais mis en minuscule (il est alors écarté).
 * null si la phrase n'a pas de mot candidat, ou s'il manque des mots pour les autres choix.
 */
export function gapCard(item: Item, rng: Rng): Card | null {
  const candidates = gapCandidates(item);
  if (candidates.length === 0) return null;
  const gapIndex = pick(candidates, rng);
  const answer = bare(tokens(item)[gapIndex]);
  const upper = startsUpper(answer);

  const inPhrase = new Set(tokens(item).map((t) => norm(bare(t))));
  const sameMeaning = new Set(
    programWords()
      .filter((w) => norm(w.en) === norm(answer))
      .map((w) => norm(w.fr)),
  );
  const proper = properNames();
  const lesson = lessonOf(item.id);
  const theme = THEMES.find((t) => t.id === lesson?.themeId);
  const pools: Item[][] = [lesson?.items ?? [], theme?.lessons.flatMap((l) => l.items) ?? [], programItems()];

  const taken = new Set([norm(answer)]);
  const wrong: string[] = [];
  for (const pool of pools) {
    for (const other of shuffle(pool, rng)) {
      if (wrong.length === 2) break;
      if (other.kind !== 'word') continue;
      const word = bare(other.en);
      if (word === '' || word.includes(' ')) continue;
      if (inPhrase.has(norm(word)) || taken.has(norm(word)) || sameMeaning.has(norm(other.fr))) continue;
      let shown: string;
      if (upper) shown = word[0].toUpperCase() + word.slice(1);
      else if (proper.has(norm(word)) || word.slice(1) !== word.slice(1).toLowerCase()) continue;
      else shown = word[0].toLowerCase() + word.slice(1);
      taken.add(norm(word));
      wrong.push(shown);
    }
  }
  if (wrong.length < 2) return null;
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

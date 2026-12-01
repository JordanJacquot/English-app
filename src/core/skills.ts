import type { CardType } from './session';
import type { ItemState } from './srs';

/** Les quatre compétences suivies : comprendre à l'oreille, comprendre à l'écrit, écrire, parler. */
export type Skill = 'ecoute' | 'lecture' | 'ecriture' | 'parole';

export const SKILLS: readonly Skill[] = ['ecoute', 'lecture', 'ecriture', 'parole'];

/** La compétence que nourrit chaque sorte de carte ; découvrir, la scène et les jeux n'en nourrissent aucune. */
export const SKILL_OF: Partial<Record<CardType, Skill>> = {
  listen: 'ecoute',
  hear: 'ecoute',
  reply: 'ecoute',
  recognize: 'lecture',
  truefalse: 'lecture',
  gap: 'lecture',
  translate: 'ecriture',
  order: 'ecriture',
  build: 'ecriture',
  spell: 'ecriture',
  speak: 'parole',
};

/** Le nombre d'essais gardés par compétence. */
export const SKILL_WINDOW = 40;

/** Essais en dessous desquels une compétence est « pas encore essayée ». */
const SKILL_MIN_TRIES = 4;

/** L'historique avec un essai de plus à la fin (« 1 » réussi, « 0 » raté), réduit aux SKILL_WINDOW derniers. */
export function recordSkill(history: string, right: boolean): string {
  return (history + (right ? '1' : '0')).slice(-SKILL_WINDOW);
}

/**
 * Le niveau d'une compétence, de 1 à 5, selon la part d'essais réussis : moins de 40 % donne 1, moins de 60 % 2,
 * moins de 75 % 3, moins de 90 % 4, sinon 5. 0 : pas encore essayée (moins de 4 essais).
 */
export function skillLevel(history: string): 0 | 1 | 2 | 3 | 4 | 5 {
  if (history.length < SKILL_MIN_TRIES) return 0;
  const share = [...history].filter((c) => c === '1').length / history.length;
  if (share < 0.4) return 1;
  if (share < 0.6) return 2;
  if (share < 0.75) return 3;
  if (share < 0.9) return 4;
  return 5;
}

/** Un mot qui résiste : au moins 2 erreurs pas encore rattrapées. */
export function isDifficult(s: ItemState): boolean {
  return s.misses >= 2;
}

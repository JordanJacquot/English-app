import { findItem, tokens } from '../../src/content';
import { gapAnswer, isTrueFalseRight, spellTarget } from '../../src/core/exercises';
import type { CardType } from '../../src/core/session';
import { fr } from '../../src/ui/dom';
import { T } from '../../src/ui/texts';

/** Laisse passer les promesses en attente (enregistrement, voix). */
export async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

function buttonsOf(root: HTMLElement): HTMLButtonElement[] {
  return [...root.querySelectorAll('button')];
}

function press(root: HTMLElement, text: string): void {
  const b = buttonsOf(root).find((x) => (x.textContent ?? '').trim() === text);
  if (!b) throw new Error(`pas de bouton « ${text} » : ${buttonsOf(root).map((x) => x.textContent).join(' | ')}`);
  b.click();
}

function choicesOf(root: HTMLElement): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .choix')];
}

/**
 * Mène la séance affichée au bout en répondant juste, par de vrais appuis sur les boutons. Un écran « Nouveau jeu »
 * est passé par « J'ai compris ». Vrai ou faux, mot manquant et épeler : la réponse juste est lue dans la carte
 * affichée (le français montré, les mots proposés, les tuiles).
 * Les cartes « dire » ne sont pas gérées : le test coupe le micro (voix qui ne peut pas écouter).
 * Renvoie le nombre de cartes vues (les présentations ne comptent pas).
 */
export async function playSessionToEnd(root: HTMLElement): Promise<number> {
  let seen = 0;
  for (let n = 0; n < 200 && root.querySelector('.ecran.fin') === null; n++) {
    if (root.querySelector('[data-intro]')) {
      press(root, T.intro.ok);
      await flush();
      continue;
    }
    const c = root.querySelector<HTMLElement>('[data-carte]');
    if (!c) throw new Error('aucune carte affichée');
    const type = c.dataset.carte as CardType;
    const it = findItem(c.dataset.element!)!;
    seen++;
    if (type === 'recognize' || type === 'listen') {
      choicesOf(root).find((b) => b.textContent === fr(it.fr))!.click();
    } else if (type === 'translate') {
      choicesOf(root).find((b) => b.textContent === it.en)!.click();
      press(root, 'Valider');
    } else if (type === 'order') {
      for (const w of tokens(it)) {
        [...root.querySelectorAll<HTMLButtonElement>('.banque .mot')].find((x) => x.textContent === w)!.click();
      }
      press(root, 'Valider');
    } else if (type === 'truefalse') {
      const shown = c.querySelector('.affirmation')!.textContent ?? '';
      const isTrue = isTrueFalseRight({ type, item: it, choices: [shown.replace(/ /g, ' ')] }, true);
      press(root, isTrue ? T.cards.saysTrue : T.cards.saysFalse);
    } else if (type === 'gap') {
      // Le mot attendu : le mot de la phrase d'origine qui manque dans la phrase affichée.
      const gapIndex = holeIndex(c);
      const answer = gapAnswer({ type, item: it, choices: [], gapIndex }).toLowerCase();
      choicesOf(root).find((b) => (b.textContent ?? '').toLowerCase() === answer)!.click();
    } else if (type === 'spell') {
      for (const letter of spellTarget(it)) {
        [...c.querySelectorAll<HTMLButtonElement>('.lettres .lettre')]
          .find((b) => !b.disabled && (b.textContent ?? '').toLowerCase() === letter)!
          .click();
      }
      press(root, 'Valider');
    } else if (type === 'speak') {
      throw new Error('carte « dire » : couper le micro dans ce test');
    }
    press(root, 'Suivant');
    await flush();
  }
  return seen;
}

/** Le rang, dans les mots de la phrase affichée, de celui qui porte le trou (la case vide). */
function holeIndex(card: HTMLElement): number {
  const phrase = card.querySelector('.phrase-trou')!;
  const words: string[] = [''];
  for (const node of phrase.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parts = (node.textContent ?? '').split(' ');
      words[words.length - 1] += parts[0];
      for (const p of parts.slice(1)) words.push(p);
    } else {
      words[words.length - 1] += '\u0000';
    }
  }
  return words.findIndex((w) => w.includes('\u0000'));
}

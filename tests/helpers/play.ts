import { findItem, tokens } from '../../src/content';
import type { CardType } from '../../src/core/session';
import { fr } from '../../src/ui/dom';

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

/**
 * Mène la séance affichée au bout en répondant juste, par de vrais appuis sur les boutons.
 * Les cartes « dire » ne sont pas gérées : le test coupe le micro (voix qui ne peut pas écouter).
 * Renvoie le nombre de cartes vues.
 */
export async function playSessionToEnd(root: HTMLElement): Promise<number> {
  let seen = 0;
  for (let n = 0; n < 200 && root.querySelector('.ecran.fin') === null; n++) {
    const c = root.querySelector<HTMLElement>('[data-carte]');
    if (!c) throw new Error('aucune carte affichée');
    const type = c.dataset.carte as CardType;
    const it = findItem(c.dataset.element!)!;
    seen++;
    if (type === 'recognize' || type === 'listen') {
      const right = [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .choix')].find(
        (b) => b.textContent === fr(it.fr),
      )!;
      right.click();
    } else if (type === 'translate') {
      [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .choix')].find((b) => b.textContent === it.en)!.click();
      press(root, 'Valider');
    } else if (type === 'order') {
      for (const w of tokens(it)) {
        [...root.querySelectorAll<HTMLButtonElement>('.banque .mot')].find((x) => x.textContent === w)!.click();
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

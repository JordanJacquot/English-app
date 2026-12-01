// Les étiquettes de mots, partagées par « Remets dans l'ordre » et « Fabriquer la phrase » : une ligne pointillée
// (qui garde sa hauteur, vide) pour la phrase, les étiquettes à poser dessous. Un appui pose l'étiquette au bout de
// la phrase, un appui sur une étiquette posée la rend ; le focus suit (voir focusAfter).
import { button, el } from '../dom';
import { T } from '../texts';

export interface WordTiles {
  /** La ligne de la phrase, puis les étiquettes à poser : à placer dans la carte, dans cet ordre. */
  line: HTMLElement;
  bank: HTMLElement;
  /** Les mots posés, dans l'ordre de la phrase. */
  chosen(): string[];
  /** Après la réponse : plus rien ne bouge, la ligne prend la couleur de la réponse. */
  finish(correct: boolean): void;
}

/** Les étiquettes de `words`, dans cet ordre ; `onChange` reçoit le nombre de mots posés à chaque changement. */
export function wordTiles(words: readonly string[], onChange: (placedCount: number) => void): WordTiles {
  /** Rangs (dans words) des étiquettes posées, dans l'ordre de la phrase. */
  let placed: number[] = [];
  let done = false;

  const line = el('div', { class: 'phrase-ordre', attrs: { role: 'group', 'aria-label': T.cards.orderSentence } });
  const bank = el('div', { class: 'banque', attrs: { role: 'group', 'aria-label': T.cards.orderWords } });

  /** Les étiquettes affichées, par rang dans words (une seule à la fois par rang : posée ou dans la réserve). */
  let shown = new Map<number, HTMLButtonElement>();

  function tile(pos: number, onTap: () => void): HTMLButtonElement {
    return button({ class: 'bouton mot', text: words[pos], attrs: { lang: 'en' } }, () => {
      if (done) return;
      const wasPlaced = placed.includes(pos);
      onTap();
      draw();
      focusAfter(pos, wasPlaced);
    });
  }

  /**
   * Au clavier, le focus ne se perd pas : une étiquette posée le passe à l'étiquette suivante encore dans la réserve
   * (en revenant au début au besoin), ou, s'il n'y en a plus, la suit sur la ligne ; une étiquette rendue le garde,
   * à sa nouvelle place dans la réserve.
   */
  function focusAfter(pos: number, wasPlaced: boolean): void {
    const free = words.map((_, p) => p).filter((p) => !placed.includes(p));
    const next = wasPlaced ? pos : (free.find((p) => p > pos) ?? free[0] ?? pos);
    shown.get(next)?.focus();
  }

  function draw(): void {
    shown = new Map();
    const make = (pos: number, onTap: () => void): HTMLButtonElement => {
      const b = tile(pos, onTap);
      shown.set(pos, b);
      return b;
    };
    line.replaceChildren(...placed.map((pos) => make(pos, () => (placed = placed.filter((p) => p !== pos)))));
    bank.replaceChildren(
      ...words.flatMap((_, pos) => (placed.includes(pos) ? [] : [make(pos, () => (placed = [...placed, pos]))])),
    );
    onChange(placed.length);
  }

  draw();
  return {
    line,
    bank,
    chosen: () => placed.map((pos) => words[pos]),
    finish(correct) {
      done = true;
      for (const b of [...line.querySelectorAll('button'), ...bank.querySelectorAll('button')]) b.disabled = true;
      line.classList.add(correct ? 'etat-juste' : 'etat-faux');
    },
  };
}

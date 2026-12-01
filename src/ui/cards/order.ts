import { tokens } from '../../content';
import { shuffle } from '../../core/choices';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { T } from '../texts';
import { feedbackZone, showResult, surtitle, wordCard, type AutoNext } from './parts';

/** Les mots mélangés ; jamais dans le bon ordre dès le départ (s'il y en a au moins deux). */
function mixed(words: string[], app: App): string[] {
  const out = shuffle(words, app.rng);
  if (words.length >= 2 && out.every((w, i) => w === words[i])) out.push(out.shift()!);
  return out;
}

/** Remettre dans l'ordre : un appui monte un mot dans la phrase, un appui sur un mot monté le redescend. */
export function render(
  app: App,
  root: HTMLElement,
  card: Card,
  onAnswer: (correct: boolean) => void,
  onNext: () => void,
  autoNext: AutoNext,
): void {
  const { item } = card;
  const words = tokens(item);
  const bankWords = mixed(words, app);
  /** Positions (dans bankWords) des mots montés, dans l'ordre de la phrase. */
  let placed: number[] = [];
  let answered = false;

  const sentence = el('div', { class: 'phrase-ordre', attrs: { role: 'group', 'aria-label': T.cards.orderSentence } });
  const bank = el('div', { class: 'banque', attrs: { role: 'group', 'aria-label': T.cards.orderWords } });
  const zone = feedbackZone();
  const validate = button({ class: 'bouton bouton-suivant', text: T.cards.validate }, () => {
    if (answered || placed.length !== words.length) return;
    answered = true;
    const correct = placed.every((pos, i) => bankWords[pos] === words[i]);
    for (const b of root.querySelectorAll<HTMLButtonElement>('.mot')) b.disabled = true;
    sentence.classList.add(correct ? 'etat-juste' : 'etat-faux');
    validate.remove();
    onAnswer(correct);
    showResult(app, zone, correct, item, onNext, autoNext);
  });

  function wordButton(pos: number, onTap: () => void): HTMLButtonElement {
    return button({ class: 'bouton mot', text: bankWords[pos], attrs: { lang: 'en' } }, () => {
      if (answered) return;
      onTap();
      draw();
    });
  }

  function draw(): void {
    sentence.replaceChildren(...placed.map((pos) => wordButton(pos, () => (placed = placed.filter((p) => p !== pos)))));
    bank.replaceChildren(
      ...bankWords.flatMap((_, pos) => (placed.includes(pos) ? [] : [wordButton(pos, () => (placed = [...placed, pos]))])),
    );
    validate.disabled = placed.length !== words.length;
  }

  draw();
  root.append(
    surtitle(T.cards.titles.order),
    wordCard([el('p', { class: 'vedette vedette-fr', text: fr(item.fr) })]),
    el('p', { class: 'consigne', text: T.cards.orderAsk }),
    sentence,
    bank,
    validate,
    zone,
  );
}

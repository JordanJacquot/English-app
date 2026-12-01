import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { T } from '../texts';
import {
  feedbackZone,
  listenRow,
  markRight,
  say,
  showResult,
  skipLink,
  slowButton,
  soundButton,
  surtitle,
  wordCard,
  type AutoNext,
} from './parts';

/**
 * Comprendre à l'oreille : une phrase entière, dite à l'arrivée et jamais écrite avant la réponse ; le gros bouton
 * pour la réentendre et la tortue ; trois phrases françaises, un appui répond. Après la réponse, la phrase anglaise
 * s'affiche au-dessus des choix.
 */
export function render(
  app: App,
  root: HTMLElement,
  card: Card,
  onAnswer: (correct: boolean) => void,
  onNext: () => void,
  autoNext: AutoNext,
): void {
  const { item } = card;
  const en = card.sentence?.en ?? item.en;
  const right = card.sentence?.fr ?? item.fr;
  const zone = feedbackZone();
  let answered = false;

  const sound = wordCard([listenRow(soundButton(app, en, T.cards.listenAgain, true), slowButton(app, en))]);
  const choices = card.choices.map((text) => button({ class: 'bouton choix', text: fr(text) }, () => confirm(text)));
  const skip = skipLink(root);

  function confirm(text: string): void {
    if (answered) return;
    answered = true;
    const correct = text === right;
    choices.forEach((b, i) => {
      b.disabled = true;
      if (card.choices[i] === right) markRight(b);
      else if (card.choices[i] === text) b.classList.add('etat-faux');
    });
    skip.remove();
    // Ce qu'elle a entendu, enfin écrit.
    sound.prepend(el('p', { class: 'phrase-entendue', text: en, attrs: { lang: 'en' } }));
    onAnswer(correct);
    // Pas tout à fait : showResult montre le bon français et redit la phrase.
    showResult(app, zone, correct, { ...item, en, fr: right }, onNext, autoNext);
  }

  root.append(surtitle(T.cards.titles.hear), sound, el('div', { class: 'reponses' }, choices), skip, zone);
  say(app, en);
}

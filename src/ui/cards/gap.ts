import { tokens } from '../../content';
import { gapAnswer } from '../../core/exercises';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { T } from '../texts';
import {
  feedbackZone,
  listenRow,
  markRight,
  sayThen,
  showResult,
  skipLink,
  soundButton,
  surtitle,
  wordCard,
  type AutoNext,
} from './parts';

/**
 * Mot manquant : une phrase déjà apprise avec un trou, sa traduction française juste dessous (c'est elle qui
 * départage deux mots proches), trois mots au choix. Un appui répond ; la phrase complète est alors affichée et dite.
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
  const answer = gapAnswer(card);
  const zone = feedbackZone();
  let answered = false;

  // La phrase, le mot attendu remplacé par une case vide soulignée (sa ponctuation reste autour).
  // Son étiquette est en français, au milieu d'une phrase anglaise.
  const slot = el('span', { class: 'trou', attrs: { role: 'img', 'aria-label': T.cards.gapBlank, lang: 'fr' } });
  const phrase = el('p', { class: 'vedette vedette-fr phrase-trou', attrs: { lang: 'en' } });
  tokens(item).forEach((word, i) => {
    if (i > 0) phrase.append(' ');
    if (i !== card.gapIndex) {
      phrase.append(word);
      return;
    }
    const at = word.indexOf(answer);
    phrase.append(word.slice(0, at), slot, word.slice(at + answer.length));
  });
  const french = el('p', { class: 'francais', text: fr(item.fr) });
  const words = wordCard([phrase, french]);

  const choices = card.choices.map((text) =>
    button({ class: 'bouton choix', text, attrs: { lang: 'en' } }, () => confirm(text)),
  );
  const skip = skipLink(root);

  function confirm(text: string): void {
    if (answered) return;
    answered = true;
    const correct = text.toLowerCase() === answer.toLowerCase();
    choices.forEach((b, i) => {
      b.disabled = true;
      const value = card.choices[i];
      if (value.toLowerCase() === answer.toLowerCase()) markRight(b);
      else if (value === text) b.classList.add('etat-faux');
    });
    skip.remove();
    // La phrase complète, le mot retrouvé mis en valeur, et un bouton pour la réentendre.
    slot.replaceWith(el('span', { class: 'mot-trouve', text: answer }));
    words.append(listenRow(soundButton(app, item.en)));
    onAnswer(correct);
    // Fausse, showResult dit la phrase ; juste, on la dit ici : elle est dite une fois dans les deux cas. Juste, la
    // séance la laisse finir avant de passer à la suite.
    const speech = correct ? sayThen(app, item.en) : undefined;
    showResult(app, zone, correct, item, onNext, autoNext, speech);
  }

  root.append(surtitle(T.cards.titles.gap), words, el('div', { class: 'reponses' }, choices), skip, zone);
}

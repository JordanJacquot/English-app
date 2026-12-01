import { isTrueFalseRight } from '../../core/exercises';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { pick, T } from '../texts';
import {
  band,
  feedbackZone,
  listenRow,
  markRight,
  say,
  showNext,
  skipLink,
  soundButton,
  surtitle,
  wordCard,
  type AutoNext,
} from './parts';

/**
 * Vrai ou faux : l'anglais en grand (dit à l'arrivée), « veut dire », et un français qui est le bon une fois sur
 * deux. Un appui sur « Vrai » ou « Faux » répond ; le bandeau rappelle toujours la bonne traduction.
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
  const zone = feedbackZone();
  let answered = false;

  const yes = button({ class: 'bouton choix', text: T.cards.saysTrue }, () => confirm(true));
  const no = button({ class: 'bouton choix', text: T.cards.saysFalse }, () => confirm(false));
  const skip = skipLink(root);

  function confirm(saysTrue: boolean): void {
    if (answered) return;
    answered = true;
    const correct = isTrueFalseRight(card, saysTrue);
    // Le bouton qu'il fallait toucher : « Vrai » si le français montré est le bon.
    const rightButton = isTrueFalseRight(card, true) ? yes : no;
    const tapped = saysTrue ? yes : no;
    for (const b of [yes, no]) b.disabled = true;
    markRight(rightButton);
    if (tapped !== rightButton) tapped.classList.add('etat-faux');
    skip.remove();
    onAnswer(correct);

    // « Thank you veut dire Merci » : la bonne traduction, que la réponse soit juste ou non.
    const reminder = el('p', { class: 'rappel' }, [
      el('span', { class: 'reponse-en', text: item.en, attrs: { lang: 'en' } }),
      document.createTextNode(` ${T.cards.means} `),
      el('span', { class: 'rappel-fr', text: fr(item.fr) }),
    ]);
    const shown = band(correct, correct ? pick(T.session.right, app.rng) : T.session.wrong, [reminder]);
    zone.replaceChildren(shown);
    // Juste : la séance passe seule à la suite. Pas tout à fait : la traduction dite, « Suivant » pour la lire.
    if (correct) {
      autoNext();
      return;
    }
    say(app, item.en);
    showNext(shown, onNext);
  }

  root.append(
    surtitle(T.cards.titles.truefalse),
    wordCard([
      el('p', { class: 'vedette', text: item.en, attrs: { lang: 'en' } }),
      el('p', { class: 'veut-dire', text: T.cards.means }),
      el('p', { class: 'affirmation', text: fr(card.choices[0] ?? '') }),
      listenRow(soundButton(app, item.en)),
    ]),
    el('div', { class: 'reponses vrai-faux' }, [yes, no]),
    skip,
    zone,
  );
  say(app, item.en);
}

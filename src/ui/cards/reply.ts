import { replyRight } from '../../core/exercises';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el } from '../dom';
import { T } from '../texts';
import { bubble, bubbleList, bubbleListen } from './bubbles';
import { feedbackZone, markRight, say, sayThen, showResult, skipLink, surtitle, type AutoNext } from './parts';

/**
 * Répondre : la réplique de l'autre personne en bulle (dite à l'arrivée, traduite dessous), trois réponses en
 * anglais ; un appui en fait entendre une, « Valider » la choisit. Juste : sa réponse s'ajoute en bulle à droite, avec
 * sa traduction, et la suite attend la fin de la réponse dite. Pas tout à fait : la bonne réponse et sa traduction dans
 * le bandeau, sans nouvel essai.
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
  const asked = card.sentence ?? { en: '', fr: '' };
  const right = replyRight(card);
  const zone = feedbackZone();
  let answered = false;
  let selected: string | null = null;
  /** La réponse choisie en dernier, dite : après une bonne réponse, la suite attend qu'elle finisse. */
  let speech: Promise<void> | undefined;

  const list = bubbleList(T.dialogue.conversation);
  list.append(bubble({ who: 'other', en: asked.en, fr: asked.fr }, bubbleListen(app, asked.en)));

  const choices = card.choices.map((text) =>
    button({ class: 'bouton choix', text, attrs: { lang: 'en', 'aria-pressed': 'false' } }, () => select(text)),
  );
  const validate = button({ class: 'bouton bouton-suivant', text: T.cards.validate }, () => confirm());
  validate.disabled = true;
  const skip = skipLink(root);

  function select(text: string): void {
    if (answered) return;
    selected = text;
    choices.forEach((b, i) => b.setAttribute('aria-pressed', String(card.choices[i] === text)));
    validate.disabled = false;
    speech = sayThen(app, text);
  }

  function confirm(): void {
    if (answered || selected === null) return;
    answered = true;
    const correct = selected === right;
    choices.forEach((b, i) => {
      b.disabled = true;
      if (card.choices[i] === right) markRight(b);
      else if (card.choices[i] === selected) b.classList.add('etat-faux');
    });
    validate.remove();
    skip.remove();
    if (correct) list.append(bubble({ who: 'you', en: right, fr: item.fr }));
    onAnswer(correct);
    showResult(app, zone, correct, item, onNext, autoNext, correct ? speech : undefined);
  }

  root.append(
    surtitle(T.cards.titles.reply),
    list,
    el('div', { class: 'reponses' }, choices),
    validate,
    skip,
    zone,
  );
  say(app, asked.en);
}

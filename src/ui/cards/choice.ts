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
  soundButton,
  surtitle,
  wordCard,
  type AutoNext,
} from './parts';

/**
 * Les trois cartes à choix. Reconnaître : l'anglais affiché et dit. Écouter : l'anglais dit, caché. Pour les deux,
 * un appui sur une traduction répond. Traduire : le français affiché ; un appui choisit une réponse anglaise et la
 * dit, « Valider » confirme.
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
  const translate = card.type === 'translate';
  const right = translate ? item.en : item.fr;
  const zone = feedbackZone();
  let answered = false;
  let selected: string | null = null;

  const choices = card.choices.map((text) =>
    button(
      { class: 'bouton choix', text: translate ? text : fr(text), attrs: translate ? { lang: 'en', 'aria-pressed': 'false' } : {} },
      () => (translate ? select(text) : confirm(text)),
    ),
  );
  const validate = translate ? button({ class: 'bouton bouton-suivant', text: T.cards.validate }, () => {
    if (selected !== null) confirm(selected);
  }) : null;
  if (validate) validate.disabled = true;

  function select(text: string): void {
    if (answered) return;
    selected = text;
    choices.forEach((b, i) => b.setAttribute('aria-pressed', String(card.choices[i] === text)));
    validate!.disabled = false;
    say(app, text);
  }

  function confirm(text: string): void {
    if (answered) return;
    answered = true;
    const correct = text === right;
    choices.forEach((b, i) => {
      b.disabled = true;
      if (card.choices[i] === right) markRight(b);
      else if (card.choices[i] === text) b.classList.add('etat-faux');
    });
    validate?.remove();
    onAnswer(correct);
    showResult(app, zone, correct, item, onNext, autoNext);
  }

  const question =
    card.type === 'recognize'
      ? [
          surtitle(T.cards.titles.recognize[item.kind]),
          wordCard([el('p', { class: 'vedette', text: item.en, attrs: { lang: 'en' } }), listenRow(soundButton(app, item.en))]),
        ]
      : card.type === 'listen'
        ? [
            surtitle(T.cards.titles.listen),
            wordCard([listenRow(soundButton(app, item.en, T.cards.listenAgain, true))]),
          ]
        : [surtitle(T.cards.titles.translate), wordCard([el('p', { class: 'vedette vedette-fr', text: fr(item.fr) })])];

  root.append(...question, el('div', { class: 'reponses' }, choices));
  if (validate) root.append(validate);
  root.append(zone);
  if (!translate) say(app, item.en);
}

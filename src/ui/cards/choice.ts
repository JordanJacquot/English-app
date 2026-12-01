import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { T } from '../texts';
import { feedbackZone, listenButton, listenRow, say, showResult } from './parts';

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
      if (card.choices[i] === right) b.classList.add('etat-juste');
      else if (card.choices[i] === text) b.classList.add('etat-faux');
    });
    validate?.remove();
    onAnswer(correct);
    showResult(app, zone, correct, item, onNext);
  }

  const question =
    card.type === 'recognize'
      ? [
          el('p', { class: 'consigne', text: T.cards.recognizeAsk }),
          el('p', { class: 'vedette', text: item.en, attrs: { lang: 'en' } }),
          listenRow(listenButton(app, item.en)),
        ]
      : card.type === 'listen'
        ? [el('p', { class: 'consigne', text: T.cards.listenAsk }), listenRow(listenButton(app, item.en, T.cards.listenAgain))]
        : [el('p', { class: 'consigne', text: T.cards.translateAsk }), el('p', { class: 'vedette', text: fr(item.fr) })];

  root.append(...question, el('div', { class: 'reponses' }, choices));
  if (validate) root.append(validate);
  root.append(zone);
  if (!translate) say(app, item.en);
}

import { isBuildRight } from '../../core/exercises';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { T } from '../texts';
import { feedbackZone, sayThen, showResult, skipLink, surtitle, wordCard, type AutoNext } from './parts';
import { wordTiles } from './tiles';

/**
 * Fabriquer la phrase : une phrase française en grand, à dire en anglais avec les étiquettes de mots (celles de la
 * phrase et deux en trop), comme « Remets dans l'ordre ». « Valider » dès qu'une étiquette est posée. Après la
 * réponse, la phrase anglaise est dite (et montrée dans le bandeau quand ce n'est pas tout à fait ça).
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
  const french = card.sentence?.fr ?? item.fr;
  const zone = feedbackZone();
  let answered = false;

  const skip = skipLink(root);
  const validate = button({ class: 'bouton bouton-suivant', text: T.cards.validate }, () => {
    const chosen = tiles.chosen();
    if (answered || chosen.length === 0) return;
    answered = true;
    const correct = isBuildRight(card, chosen);
    tiles.finish(correct);
    validate.remove();
    skip.remove();
    onAnswer(correct);
    // Juste : la phrase est dite ici, et la séance la laisse finir ; pas tout à fait, showResult la montre et la dit.
    const speech = correct ? sayThen(app, en) : undefined;
    showResult(app, zone, correct, { ...item, en, fr: french }, onNext, autoNext, speech);
  });
  const tiles = wordTiles(card.choices, (count) => (validate.disabled = count === 0));

  root.append(
    surtitle(T.cards.titles.build),
    wordCard([el('p', { class: 'vedette vedette-fr', text: fr(french) })]),
    tiles.line,
    tiles.bank,
    validate,
    skip,
    zone,
  );
}

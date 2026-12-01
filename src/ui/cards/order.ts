import { tokens } from '../../content';
import { shuffle } from '../../core/choices';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { T } from '../texts';
import { feedbackZone, showResult, surtitle, wordCard, type AutoNext } from './parts';
import { wordTiles } from './tiles';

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
  let answered = false;

  const zone = feedbackZone();
  const validate = button({ class: 'bouton bouton-suivant', text: T.cards.validate }, () => {
    const chosen = tiles.chosen();
    if (answered || chosen.length !== words.length) return;
    answered = true;
    const correct = chosen.every((w, i) => w === words[i]);
    tiles.finish(correct);
    validate.remove();
    onAnswer(correct);
    showResult(app, zone, correct, item, onNext, autoNext);
  });
  const tiles = wordTiles(mixed(words, app), (count) => (validate.disabled = count !== words.length));

  root.append(
    surtitle(T.cards.titles.order),
    wordCard([el('p', { class: 'vedette vedette-fr', text: fr(item.fr) })]),
    el('p', { class: 'consigne', text: T.cards.orderAsk }),
    tiles.line,
    tiles.bank,
    validate,
    zone,
  );
}

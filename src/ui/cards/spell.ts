import { spellTarget } from '../../core/exercises';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { T } from '../texts';
import {
  feedbackZone,
  listenRow,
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
 * Épeler : le français et le mot dit (jamais écrit avant la réponse). Une case par lettre, espaces et apostrophes
 * déjà en place ; un appui sur une tuile pose sa lettre dans la première case libre, un appui sur une case remplie
 * rend la lettre. « Valider » quand toutes les cases sont remplies.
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
  const target = spellTarget(item);
  const zone = feedbackZone();
  /** Pour chaque case, le rang (dans card.choices) de la tuile posée, ou null. */
  const filled: (number | null)[] = target.map(() => null);
  let answered = false;

  const slots = target.map((_, i) =>
    button({ class: 'case', attrs: { 'aria-label': T.cards.spellEmpty } }, () => {
      const t = filled[i];
      if (answered || t === null) return;
      filled[i] = null;
      draw();
      // La case vidée devient inactive : le focus va à la tuile rendue.
      tiles[t].focus({ preventScroll: true });
    }),
  );
  const tiles = card.choices.map((letter, t) =>
    button({ class: 'bouton lettre', text: letter.toUpperCase() }, () => {
      const free = filled.indexOf(null);
      if (answered || free < 0 || filled.includes(t)) return;
      filled[free] = t;
      draw();
      // La tuile posée disparaît : le focus va à la tuile libre suivante, ou à « Valider » quand le mot est complet.
      const after = [...tiles.slice(t + 1), ...tiles.slice(0, t)].find((b) => !b.disabled);
      (filled.includes(null) && after ? after : validate).focus({ preventScroll: true });
    }),
  );

  // Les cases dans l'ordre du mot : une par lettre, l'espace et l'apostrophe déjà là, à part.
  const row = el('div', { class: 'cases', attrs: { role: 'group', 'aria-label': T.cards.spellSlots } });
  let next = 0;
  for (const c of item.en) {
    const lower = c.toLowerCase();
    if (lower >= 'a' && lower <= 'z') row.append(slots[next++]);
    else if (c === ' ') row.append(el('span', { class: 'case-espace', attrs: { 'aria-hidden': 'true' } }));
    else row.append(el('span', { class: 'case-apostrophe', text: c, attrs: { 'aria-hidden': 'true' } }));
  }
  const bank = el('div', { class: 'lettres', attrs: { role: 'group', 'aria-label': T.cards.spellLetters } }, tiles);
  const skip = skipLink(root);

  const validate = button({ class: 'bouton bouton-suivant', text: T.cards.validate }, () => {
    if (answered || filled.includes(null)) return;
    answered = true;
    const correct = filled.every((t, i) => card.choices[t!] === target[i]);
    for (const b of [...slots, ...tiles]) b.disabled = true;
    row.classList.add(correct ? 'etat-juste' : 'etat-faux');
    validate.remove();
    skip.remove();
    onAnswer(correct);
    showResult(app, zone, correct, item, onNext, autoNext);
  });

  function draw(): void {
    slots.forEach((s, i) => {
      const t = filled[i];
      s.textContent = t === null ? '' : card.choices[t].toUpperCase();
      s.disabled = t === null;
      s.classList.toggle('case-remplie', t !== null);
      s.setAttribute('aria-label', t === null ? T.cards.spellEmpty : T.cards.spellFilled(card.choices[t]));
    });
    tiles.forEach((b, t) => {
      const used = filled.includes(t);
      b.disabled = used;
      b.classList.toggle('lettre-posee', used);
    });
    validate.disabled = filled.includes(null);
  }

  draw();
  root.append(
    surtitle(T.cards.titles.spell),
    wordCard([
      el('p', { class: 'vedette vedette-fr', text: fr(item.fr) }),
      listenRow(soundButton(app, item.en), slowButton(app, item.en)),
    ]),
    row,
    bank,
    validate,
    skip,
    zone,
  );
  say(app, item.en);
}

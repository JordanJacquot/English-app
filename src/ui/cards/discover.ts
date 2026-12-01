import type { Card } from '../../core/session';
import type { App } from '../app';
import { el, fr } from '../dom';
import { listenButton, listenRow, say, showNext, slowButton } from './parts';

/** Découvrir : l'anglais en gros, le français, l'aide à la prononciation ; le son part tout seul. */
export function render(
  app: App,
  root: HTMLElement,
  card: Card,
  onAnswer: (correct: boolean) => void,
  onNext: () => void,
): void {
  const { item } = card;
  const zone = el('div', { class: 'retour' });
  root.append(
    el('p', { class: 'vedette', text: item.en, attrs: { lang: 'en' } }),
    el('p', { class: 'francais', text: fr(item.fr) }),
    el('p', { class: 'prononciation', text: item.say }),
    listenRow(listenButton(app, item.en), slowButton(app, item.en)),
    zone,
  );
  // Une découverte compte toujours comme réussie, notée quand elle passe à la suite. Le focus est donné sans faire
  // défiler : la carte doit rester vue depuis le haut.
  showNext(
    zone,
    () => {
      onAnswer(true);
      onNext();
    },
    false,
  );
  say(app, item.en);
}

import type { Card } from '../../core/session';
import { matchesSpoken } from '../../core/speech';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { T } from '../texts';
import { feedbackZone, listenButton, listenRow, say, showNext } from './parts';

/** Essais au micro avant de passer à la suite, quoi qu'il arrive. */
const ATTEMPTS = 2;

/**
 * Dire : elle touche le micro et répète. Réussi : « Bien dit ! ». Raté : « Presque, écoute encore », le modèle est
 * redit, un second essai. Ensuite « Suivant ». Dire ne pénalise jamais : la carte compte toujours comme réussie.
 */
export function render(
  app: App,
  root: HTMLElement,
  card: Card,
  onAnswer: (correct: boolean) => void,
  onNext: () => void,
): void {
  const { item } = card;
  const zone = feedbackZone();
  let attempts = 0;

  const mic = button(
    { class: 'bouton micro', attrs: { 'aria-label': T.cards.mic } },
    async () => {
      if (mic.disabled) return;
      mic.disabled = true;
      zone.replaceChildren(el('p', { class: 'message', text: T.cards.listening }));
      const heard = await app.voice.listen();
      // Carte quittée pendant l'écoute : plus rien à faire.
      if (!root.isConnected) return;
      attempts++;
      const ok = matchesSpoken(item.en, heard);
      zone.replaceChildren(
        el('p', { class: `message ${ok ? 'etat-juste' : 'etat-faux'}`, text: ok ? T.cards.spokeWell : T.cards.spokeAlmost }),
      );
      if (!ok) say(app, item.en);
      if (ok || attempts >= ATTEMPTS) {
        mic.remove();
        onAnswer(true);
        showNext(zone, onNext);
      } else {
        mic.disabled = false;
      }
    },
    [el('span', { class: 'icone', text: T.cards.icons.mic, attrs: { 'aria-hidden': 'true' } })],
  );

  root.append(
    el('p', { class: 'vedette', text: item.en, attrs: { lang: 'en' } }),
    el('p', { class: 'francais', text: fr(item.fr) }),
    el('p', { class: 'prononciation', text: item.say }),
    listenRow(listenButton(app, item.en)),
    el('p', { class: 'consigne', text: T.cards.speakAsk }),
    mic,
    zone,
  );
}

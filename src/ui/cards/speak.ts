import type { Card } from '../../core/session';
import { matchesSpoken } from '../../core/speech';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { T } from '../texts';
import { band, feedbackZone, listenRow, showNext, soundButton, surtitle, wordCard, type AutoNext } from './parts';

/** Essais au micro avant de passer à la suite, quoi qu'il arrive. */
const ATTEMPTS = 2;

/** Attente maximale de la fin du modèle redit avant de rendre le micro, en millisecondes. */
const REPLAY_MAX = 4_000;

/**
 * Événement émis (il remonte) par la carte quand la reconnaissance n'a pas pu se faire : la séance retire alors les
 * cartes Dire, sans message.
 */
export const MIC_UNAVAILABLE = 'micro-indisponible';

/**
 * Dire : elle touche le micro et répète. Réussi : « Bien dit ! », et la séance passe seule à la suite. Raté :
 * « Presque, écoute encore », le modèle est redit, un second essai ; raté encore, le modèle redit et « Suivant ».
 * Dire ne pénalise jamais : la carte compte toujours comme réussie.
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
  const listen = soundButton(app, item.en);
  let attempts = 0;

  /** Redit le modèle ; se résout à la fin du son, ou au bout de REPLAY_MAX si la voix ne le dit jamais. */
  function replay(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, REPLAY_MAX);
    });
    const spoken = app.voice.speak(item.en, { slow: app.progress.settings.slowVoice });
    return Promise.race([spoken, limit]).finally(() => clearTimeout(timer));
  }

  const mic = button(
    { class: 'bouton micro', attrs: { 'aria-label': T.cards.mic } },
    async () => {
      if (mic.disabled) return;
      mic.disabled = true;
      mic.classList.add('micro-ecoute');
      // Pendant l'écoute, le téléphone ne doit rien dire : le micro l'entendrait.
      listen.disabled = true;
      zone.replaceChildren(el('p', { class: 'message', text: T.cards.listening }));
      const heard = await app.voice.listen();
      // Carte quittée pendant l'écoute : plus rien à faire.
      if (!root.isConnected) return;
      mic.classList.remove('micro-ecoute');
      listen.disabled = false;
      if (heard === null) {
        zone.replaceChildren();
        root.dispatchEvent(new Event(MIC_UNAVAILABLE, { bubbles: true }));
        return;
      }
      attempts++;
      const ok = matchesSpoken(item.en, heard);
      const shown = band(ok, ok ? T.cards.spokeWell : T.cards.spokeAlmost);
      zone.replaceChildren(shown);
      if (ok || attempts >= ATTEMPTS) {
        mic.remove();
        onAnswer(true);
        if (ok) autoNext();
        else {
          void replay();
          showNext(shown, onNext);
        }
      } else {
        // Le micro revient seulement une fois le modèle redit, pour ne pas entendre la voix du téléphone.
        await replay();
        if (root.isConnected) mic.disabled = false;
      }
    },
    [icon('mic')],
  );

  root.append(
    surtitle(T.cards.titles.speak),
    wordCard([
      el('p', { class: 'vedette', text: item.en, attrs: { lang: 'en' } }),
      el('p', { class: 'prononciation', text: item.say }),
      el('p', { class: 'francais', text: fr(item.fr) }),
      listenRow(listen),
    ]),
    el('p', { class: 'consigne', text: T.cards.speakAsk }),
    mic,
    zone,
  );
}

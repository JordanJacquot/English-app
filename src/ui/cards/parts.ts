// Morceaux communs aux cartes : boutons d'écoute, réponse montrée après un choix, bouton « Suivant ».
import type { Item } from '../../content/types';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { pick, T } from '../texts';

/** Dit l'anglais à la vitesse réglée, sans jamais attendre la fin du son. */
export function say(app: App, text: string, slow = app.progress.settings.slowVoice): void {
  void app.voice.speak(text, { slow });
}

/** Bouton d'écoute (vitesse réglée) : l'icône et `label` en clair, ou l'icône seule si `iconOnly`. */
export function listenButton(app: App, text: string, label: string = T.cards.listen, iconOnly = false): HTMLButtonElement {
  return button(
    {
      class: `bouton bouton-secondaire ${iconOnly ? 'bouton-icone' : 'bouton-ecoute'}`,
      attrs: { 'aria-label': label },
    },
    () => say(app, text),
    [
      el('span', { class: 'icone', text: T.cards.icons.listen, attrs: { 'aria-hidden': 'true' } }),
      !iconOnly && el('span', { text: label }),
    ],
  );
}

/** Une ligne de liste : l'anglais, le français dessous, et le bouton pour écouter. */
export function wordLine(app: App, item: Item, listenLabel: string): HTMLElement {
  return el('li', { class: 'nouveaute' }, [
    el('div', { class: 'nouveaute-textes' }, [
      el('p', { class: 'nouveaute-en', text: item.en, attrs: { lang: 'en' } }),
      el('p', { class: 'aide', text: fr(item.fr) }),
    ]),
    listenButton(app, item.en, listenLabel, true),
  ]);
}

/** Bouton tortue : toujours lent. */
export function slowButton(app: App, text: string): HTMLButtonElement {
  return button(
    { class: 'bouton bouton-secondaire bouton-icone', attrs: { 'aria-label': T.cards.slow } },
    () => say(app, text, true),
    [el('span', { class: 'icone', text: T.cards.icons.slow, attrs: { 'aria-hidden': 'true' } })],
  );
}

/** Rangée de boutons d'écoute. */
export function listenRow(...buttons: HTMLButtonElement[]): HTMLElement {
  return el('div', { class: 'rangee-ecoute' }, buttons);
}

/** Zone du message après une réponse, lue par le lecteur d'écran. */
export function feedbackZone(): HTMLElement {
  return el('div', { class: 'retour', attrs: { 'aria-live': 'polite' } });
}

/** Le bouton « Suivant », qui prend le focus ; sans `scroll`, la page ne défile pas jusqu'à lui. */
export function showNext(zone: HTMLElement, onNext: () => void, scroll = true): HTMLButtonElement {
  const next = button({ class: 'bouton bouton-suivant', text: T.cards.next }, onNext);
  zone.append(next);
  if (scroll) next.focus();
  else next.focus({ preventScroll: true });
  return next;
}

/**
 * Après une réponse : bonne, un message court ; fausse, un message neutre, la bonne réponse montrée et dite.
 * Puis « Suivant ».
 */
export function showResult(app: App, zone: HTMLElement, correct: boolean, item: Item, onNext: () => void): void {
  zone.replaceChildren();
  if (correct) {
    zone.append(el('p', { class: 'message etat-juste', text: pick(T.session.right, app.rng) }));
  } else {
    zone.append(
      el('div', { class: 'message etat-faux' }, [
        el('p', { text: T.session.wrong }),
        el('p', { class: 'aide-reponse', text: T.cards.rightAnswer }),
        el('p', { class: 'reponse-en', text: item.en, attrs: { lang: 'en' } }),
        el('p', { text: fr(item.fr) }),
      ]),
    );
    say(app, item.en);
  }
  showNext(zone, onNext);
}

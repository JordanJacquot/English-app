// Morceaux communs aux cartes : surtitre, carte du mot, boutons d'écoute, coche du choix juste, bandeau de retour
// après une réponse, bouton « Suivant » (quand il faut le temps de lire ; sinon la séance passe seule à la suite).
import type { Item } from '../../content/types';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { pick, T } from '../texts';

/**
 * Événement émis (il remonte) par une carte quand elle est passée par « Passer » : la séance retire la carte sans
 * résultat ni remise.
 */
export const SKIP_CARD = 'carte-passee';

/**
 * Le lien discret « Passer » d'un exercice. Il prévient la séance par SKIP_CARD ; une carte déjà quittée ne prévient
 * plus personne. La carte le retire une fois la réponse donnée.
 */
export function skipLink(root: HTMLElement): HTMLButtonElement {
  return button({ class: 'lien passer', text: T.cards.skip }, () => {
    if (root.isConnected) root.dispatchEvent(new Event(SKIP_CARD, { bubbles: true }));
  });
}

/**
 * Après une bonne réponse, la carte demande à la séance de passer seule à la suite, sans « Suivant ». `speech` : la
 * phrase que la carte dit à ce moment, que la séance laisse finir (dans la limite de son attente maximale).
 */
export type AutoNext = (speech?: Promise<void>) => void;

/** Dit l'anglais à la vitesse réglée, sans jamais attendre la fin du son. */
export function say(app: App, text: string, slow = app.progress.settings.slowVoice): void {
  void app.voice.speak(text, { slow });
}

/** Dit l'anglais à la vitesse réglée ; la promesse se résout à la fin du son (jamais en erreur). */
export function sayThen(app: App, text: string): Promise<void> {
  return app.voice.speak(text, { slow: app.progress.settings.slowVoice }).catch(() => {});
}

/** Le petit titre d'une carte, au-dessus du mot (« Nouveau mot », « Comment dit-on ? »...). */
export function surtitle(text: string): HTMLElement {
  return el('p', { class: 'surtitre', text });
}

/** La carte teintée qui porte le mot : le texte en grand, puis ce qui l'accompagne. */
export function wordCard(children: (Node | null | false)[]): HTMLElement {
  return el('div', { class: 'carte carte-mot' }, children);
}

/**
 * Événement émis (il remonte) par un bouton d'écoute de la carte, avec la promesse de fin du son (`detail`) : pendant
 * l'attente après une bonne réponse, la séance laisse finir ce son avant de passer à la suite.
 */
export const LISTENED = 'ecoute-demandee';

/** Dit l'anglais depuis un bouton d'écoute de la carte, et prévient la séance par LISTENED. */
export function listenFrom(app: App, from: HTMLElement, text: string, slow: boolean): void {
  const speech = app.voice.speak(text, { slow }).catch(() => {});
  from.dispatchEvent(new CustomEvent<Promise<void>>(LISTENED, { bubbles: true, detail: speech }));
}

/** Le gros bouton rond pour écouter (vitesse réglée) ; `big` pour la carte qui n'a que le son. */
export function soundButton(app: App, text: string, label: string = T.cards.listen, big = false): HTMLButtonElement {
  const b = button(
    { class: `bouton-son${big ? ' bouton-son-grand' : ''}`, attrs: { 'aria-label': label } },
    () => listenFrom(app, b, text, app.progress.settings.slowVoice),
    [icon('sound')],
  );
  return b;
}

/** Bouton d'écoute à icône seule d'une ligne de liste. */
export function listenButton(app: App, text: string, label: string): HTMLButtonElement {
  return button(
    { class: 'bouton bouton-secondaire bouton-icone', attrs: { 'aria-label': label } },
    () => say(app, text),
    [icon('sound')],
  );
}

/** Une ligne de liste : l'anglais, le français dessous, et le bouton pour écouter. */
export function wordLine(app: App, item: Item, listenLabel: string): HTMLElement {
  return el('li', { class: 'nouveaute' }, [
    el('div', { class: 'nouveaute-textes' }, [
      el('p', { class: 'nouveaute-en', text: item.en, attrs: { lang: 'en' } }),
      el('p', { class: 'aide', text: fr(item.fr) }),
    ]),
    listenButton(app, item.en, listenLabel),
  ]);
}

/** Bouton tortue, rond, à côté du gros bouton d'écoute : toujours lent. */
export function slowButton(app: App, text: string): HTMLButtonElement {
  const b = button({ class: 'bouton-tortue', attrs: { 'aria-label': T.cards.slow } }, () => listenFrom(app, b, text, true), [
    icon('turtle'),
  ]);
  return b;
}

/** Rangée des boutons d'écoute, sous le texte de la carte. */
export function listenRow(...buttons: HTMLButtonElement[]): HTMLElement {
  return el('div', { class: 'rangee-ecoute' }, buttons);
}

/** Le choix juste, une fois la réponse donnée : une coche au bout de la ligne. */
export function markRight(choice: HTMLButtonElement): void {
  choice.classList.add('etat-juste');
  choice.append(icon('check'));
}

/** Zone du retour après une réponse, lue par le lecteur d'écran. */
export function feedbackZone(): HTMLElement {
  return el('div', { class: 'retour', attrs: { 'aria-live': 'polite' } });
}

/** Le bandeau du retour, juste ou pas tout à fait : le message, puis ce qu'on y ajoute. */
export function band(correct: boolean, message: string, extra: (Node | null | false)[] = []): HTMLElement {
  return el('div', { class: `bandeau ${correct ? 'etat-juste' : 'etat-faux'}` }, [
    el('p', { class: 'bandeau-message' }, [correct && icon('check'), el('span', { text: message })]),
    ...extra,
  ]);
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
 * Après une réponse, dans un bandeau : bonne, un message court, et la séance passe seule à la suite (après
 * `speech`, la phrase dite par la carte, s'il y en a une) ; fausse, un message neutre, la bonne réponse montrée et
 * dite, et « Suivant » pour prendre le temps de la lire.
 */
export function showResult(
  app: App,
  zone: HTMLElement,
  correct: boolean,
  item: Item,
  onNext: () => void,
  autoNext: AutoNext,
  speech?: Promise<void>,
): void {
  const shown = correct
    ? band(true, pick(T.session.right, app.rng))
    : band(false, T.session.wrong, [
        el('div', { class: 'bonne-reponse' }, [
          el('p', { class: 'aide-reponse', text: T.cards.rightAnswer }),
          el('p', { class: 'reponse-en', text: item.en, attrs: { lang: 'en' } }),
          el('p', { text: fr(item.fr) }),
        ]),
      ]);
  zone.replaceChildren(shown);
  if (correct) {
    autoNext(speech);
    return;
  }
  say(app, item.en);
  showNext(shown, onNext);
}

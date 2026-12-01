// Les bulles d'une scène, partagées par l'écran de petite conversation et par les cartes « écouter la scène » et
// « répondre » : l'autre personne à gauche (bulle teintée), elle à droite (bulle pleine d'accent), l'anglais puis la
// traduction dessous. Et l'attente de la fin d'une phrase dite, bornée pour qu'une voix muette ne bloque rien.
import type { DialogueTurn } from '../../content/dialogues/types';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { T } from '../texts';
import { listenFrom } from './parts';

/** Attente maximale de la fin d'une phrase dite avant d'enchaîner, en millisecondes. */
export const SPEECH_MAX = 8_000;

/** Une minuterie sous forme de promesse. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Se résout quand `speech` est dite, ou au plus tard au bout de SPEECH_MAX (`wait` fournit la minuterie, pour qu'un
 * écran puisse l'annuler).
 */
export function saidOrMax(speech: Promise<void>, wait: (ms: number) => Promise<void> = sleep): Promise<void> {
  return Promise.race([speech, wait(SPEECH_MAX)]);
}

/** La liste des bulles, lue au fur et à mesure par le lecteur d'écran. */
export function bubbleList(label: string): HTMLElement {
  return el('ol', { class: 'bulles', attrs: { 'aria-label': label, 'aria-live': 'polite' } });
}

/** Le petit bouton rond pour réécouter une bulle (vitesse réglée), sous son texte. */
export function bubbleListen(app: App, text: string): HTMLButtonElement {
  const b = button({ class: 'bouton-rond bulle-ecoute', attrs: { 'aria-label': T.dialogue.listen } }, () =>
    listenFrom(app, b, text, app.progress.settings.slowVoice),
  [icon('sound')]);
  return b;
}

/** Une bulle : l'autre personne à gauche, elle à droite ; `listen`, le bouton pour réécouter, sous le texte. */
export function bubble(turn: Pick<DialogueTurn, 'who' | 'en' | 'fr'>, listen: HTMLButtonElement | null = null): HTMLElement {
  const mine = turn.who === 'you';
  return el('li', { class: `bulle ${mine ? 'bulle-moi' : 'bulle-autre'}`, attrs: { 'data-qui': mine ? 'moi' : 'autre' } }, [
    el('div', { class: 'bulle-textes' }, [
      el('p', { class: 'bulle-en', text: turn.en, attrs: { lang: 'en' } }),
      el('p', { class: 'bulle-fr', text: fr(turn.fr) }),
    ]),
    listen,
  ]);
}

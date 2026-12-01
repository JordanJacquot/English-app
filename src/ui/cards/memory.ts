import type { Item } from '../../content/types';
import { shuffle } from '../../core/choices';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { T } from '../texts';
import { band, feedbackZone, say, showNext, surtitle } from './parts';

/** Le temps pendant lequel deux cartes qui ne vont pas ensemble restent visibles, en millisecondes. */
export const FLIP_BACK_DELAY = 1_200;

interface Face {
  item: Item;
  side: 'en' | 'fr';
  card: HTMLButtonElement;
  up: boolean;
}

/**
 * Paires cachées, jeu non noté : huit cartes cachées, les mots anglais et leurs traductions, mélangés. Un appui
 * retourne une carte (l'anglais est dit) ; deux cartes qui vont ensemble restent visibles, en vert ; sinon elles se
 * cachent de nouveau après un instant, et rien ne se retourne pendant ce temps. Aucun message quand elles ne vont pas
 * ensemble. Tout trouvé : bravo et « Suivant ». « Passer ce jeu » est toujours là ; le jeu compte alors comme fait.
 */
export function render(
  app: App,
  root: HTMLElement,
  card: Card,
  onAnswer: (correct: boolean) => void,
  onNext: () => void,
): void {
  const pairs = card.group ?? [card.item];
  const zone = feedbackZone();
  const found = new Set<string>();
  let up: Face[] = [];
  let waiting = false;
  let finished = false;

  const faces: Face[] = shuffle(
    pairs.flatMap((item) => [
      { item, side: 'en' as const },
      { item, side: 'fr' as const },
    ]),
    app.rng,
  ).map((f) => {
    const face: Face = { ...f, up: false, card: button({ class: 'memoire-carte' }, () => turn(face)) };
    return face;
  });
  faces.forEach(hide);

  const skip = button({ class: 'lien passer', text: T.games.skip }, () => {
    if (finished) return;
    finished = true;
    onAnswer(true);
    onNext();
  });

  function show(f: Face): void {
    f.up = true;
    f.card.classList.add('retournee', f.side === 'en' ? 'memoire-en' : 'memoire-fr');
    const word = f.side === 'en' ? f.item.en : fr(f.item.fr);
    // L'étiquette visible est abrégée pour tenir ; le lecteur d'écran lit la langue en toutes lettres.
    f.card.setAttribute('aria-label', f.side === 'en' ? T.games.faceEn(word) : T.games.faceFr(word));
    f.card.replaceChildren(
      el('span', {
        class: 'memoire-langue',
        text: f.side === 'en' ? T.games.tagEn : T.games.tagFr,
        attrs: { 'aria-hidden': 'true' },
      }),
      el('span', { class: 'memoire-mot', text: word, attrs: { lang: f.side } }),
    );
  }

  function hide(f: Face): void {
    f.up = false;
    f.card.classList.remove('retournee', 'memoire-en', 'memoire-fr');
    f.card.setAttribute('aria-label', T.games.hidden);
    f.card.replaceChildren();
  }

  function turn(f: Face): void {
    if (finished || waiting || f.up) return;
    show(f);
    if (f.side === 'en') say(app, f.item.en);
    up.push(f);
    if (up.length < 2) return;
    const [a, b] = up;
    up = [];
    if (a.item.id === b.item.id) {
      found.add(a.item.id);
      for (const x of [a, b]) {
        x.card.classList.add('etat-juste');
        x.card.disabled = true;
        x.card.querySelector('.memoire-langue')!.append(icon('check'));
      }
      if (found.size === pairs.length) end();
      return;
    }
    // Pas ensemble : visibles un instant, puis cachées ; rien ne se retourne en attendant.
    waiting = true;
    setTimeout(() => {
      if (!root.isConnected) return;
      hide(a);
      hide(b);
      waiting = false;
    }, FLIP_BACK_DELAY);
  }

  function end(): void {
    finished = true;
    skip.remove();
    onAnswer(true);
    const shown = band(true, T.games.memoryDone);
    zone.replaceChildren(shown);
    showNext(shown, onNext);
  }

  root.append(
    surtitle(T.cards.titles.memory),
    el(
      'div',
      { class: 'memoire', attrs: { role: 'group', 'aria-label': T.games.cards } },
      faces.map((f) => f.card),
    ),
    skip,
    zone,
  );
}

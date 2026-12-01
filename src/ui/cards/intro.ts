// L'écran « Nouveau jeu » : montré une seule fois, avant la première carte d'un exercice nouveau. Ce n'est pas une
// carte : il ne compte pas et ne fait pas avancer la barre.
//
// Pour présenter un nouvel exercice (une conversation, par exemple) : ajouter son nom et sa phrase dans
// T.intro.games, et son dessin ci-dessous dans INTROS. Le type doit aussi figurer dans INTRO_TYPES (src/core).
import { button, el } from '../dom';
import { icon, type IconName } from '../icons';
import { T } from '../texts';
import { surtitle } from './parts';

export type IntroType = keyof typeof T.intro.games;

/** Le dessin de chaque présentation. */
const INTROS: Record<IntroType, IconName> = {
  truefalse: 'truefalse',
  gap: 'gap',
  spell: 'letters',
  match: 'match',
  memory: 'memory',
  dialogue: 'bubble',
  hear: 'sound',
  build: 'tiles',
  reply: 'bubbles',
};

/** Vrai si cet exercice a un écran « Nouveau jeu ». */
export function hasIntro(type: string): type is IntroType {
  return Object.prototype.hasOwnProperty.call(INTROS, type);
}

/**
 * Affiche la présentation de `type` dans `root` : surtitre « Nouveau jeu », un dessin, le nom du jeu, une phrase,
 * et « J'ai compris », qui appelle `onDone` une seule fois. Le bouton prend le focus sans faire défiler.
 */
export function render(root: HTMLElement, type: IntroType, onDone: () => void): void {
  const game = T.intro.games[type];
  let done = false;
  const ok = button({ class: 'bouton bouton-principal' }, () => {
    if (done) return;
    done = true;
    onDone();
  }, [el('span', { class: 'bouton-titre', text: T.intro.ok })]);

  root.dataset.intro = type;
  root.classList.add('intro');
  root.append(
    surtitle(T.intro.title),
    el('div', { class: 'carte intro-carte' }, [
      el('div', { class: 'intro-dessin' }, [icon(INTROS[type])]),
      el('h2', { class: 'sous-titre intro-nom', text: game.name }),
      el('p', { class: 'texte', text: game.text }),
    ]),
    el('div', { class: 'intro-bas' }, [ok]),
  );
  ok.focus({ preventScroll: true });
}

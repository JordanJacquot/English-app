// Écouter la scène : la petite scène de la leçon, réplique par réplique, en bulles (l'autre personne à gauche, elle
// à droite), chacune dite à son tour, l'anglais et la traduction. Elle n'a rien d'autre à faire que suivre ; la carte
// n'est jamais notée. « Suivant » vient quand tout a été dit, jamais de passage tout seul à la suite.
import { findDialogue } from '../../content/dialogues';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { T } from '../texts';
import { bubble, bubbleList, saidOrMax } from './bubbles';
import { sayThen, showNext, SKIP_CARD, skipLink, surtitle } from './parts';

/**
 * Chaque réplique reste seule au moins SCENE_TURN_MIN avant la suivante (le temps de la lire, même sans voix), et la
 * suivante attend la fin de la phrase dite (au plus SPEECH_MAX) puis une pause de SCENE_PAUSE, en millisecondes.
 */
export const SCENE_TURN_MIN = 1_500;
export const SCENE_PAUSE = 600;

let turnMin = SCENE_TURN_MIN;
let pause = SCENE_PAUSE;

/**
 * Pour les tests seulement : raccourcit ces délais (sans argument, remet ceux de l'appli), pour jouer une séance
 * entière sans attendre. Renvoie les délais d'avant, dans le même ordre.
 */
export function setSceneDelays(min = SCENE_TURN_MIN, gap = SCENE_PAUSE): [number, number] {
  const before: [number, number] = [turnMin, pause];
  turnMin = min;
  pause = gap;
  return before;
}

/** Fait défiler juste assez pour montrer `target` (sans rien faire si le navigateur ne sait pas). */
function reveal(target: Element): void {
  if (target instanceof HTMLElement && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' });
}

export function render(
  app: App,
  root: HTMLElement,
  card: Card,
  onAnswer: (correct: boolean) => void,
  onNext: () => void,
): void {
  const dialogue = findDialogue(card.dialogueId ?? '');
  if (!dialogue) {
    // Scène inconnue : la carte est passée sans être notée (une fois la séance prête à l'entendre).
    queueMicrotask(() => {
      if (root.isConnected) root.dispatchEvent(new Event(SKIP_CARD, { bubbles: true }));
    });
    return;
  }
  const turns = dialogue.turns;

  /** Change à chaque lecture (ou relecture) : une lecture remplacée, ou une carte quittée, ne fait plus rien. */
  let run = 0;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let heard = false;

  const top = surtitle(T.cards.titles.scene);
  const list = bubbleList(T.cards.sceneTurns);
  const next = el('div', { class: 'scene-suite' });
  const skip = skipLink(root);
  const replay = button(
    { class: 'bouton-rond scene-reecouter', attrs: { 'aria-label': T.cards.sceneReplay } },
    () => {
      if (!root.isConnected) return;
      void app.voice.stop();
      play();
      // Tout reprend du début : le haut de la scène revient à l'écran.
      if (typeof top.scrollIntoView === 'function') top.scrollIntoView({ block: 'start' });
    },
    [icon('again')],
  );

  const alive = (r: number): boolean => r === run && root.isConnected;
  const after = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      timers.push(setTimeout(resolve, ms));
    });

  /** Lit la scène depuis le début. */
  function play(): void {
    const r = ++run;
    for (const t of timers) clearTimeout(t);
    timers = [];
    list.replaceChildren();
    say(r, 0);
  }

  /** Montre et dit la réplique de rang `k`, puis, son temps passé, la suivante ou la fin. */
  function say(r: number, k: number): void {
    if (!alive(r)) return;
    const turn = turns[k];
    const shown = bubble(turn);
    list.append(shown);
    if (k > 0) reveal(shown);
    // Sans voix anglaise, rien n'est dit : les répliques viennent seulement à un rythme de lecture.
    const said =
      app.hasVoice === false ? Promise.resolve() : saidOrMax(sayThen(app, turn.en), after).then(() => after(pause));
    void Promise.all([after(turnMin), said]).then(() => {
      if (!alive(r)) return;
      if (k + 1 < turns.length) say(r, k + 1);
      else end();
    });
  }

  /** Tout a été dit : la scène compte comme écoutée, et « Suivant » vient sous les bulles (une seule fois). */
  function end(): void {
    if (heard) return;
    heard = true;
    skip.remove();
    onAnswer(true);
    showNext(next, onNext);
  }

  root.append(
    top,
    el('div', { class: 'scene-haut' }, [
      el('div', { class: 'scene-titres' }, [
        el('p', { class: 'scene-lieu', text: fr(dialogue.place) }),
        el('h2', { class: 'sous-titre scene-titre', text: fr(dialogue.title) }),
      ]),
      replay,
    ]),
    list,
    next,
    skip,
  );
  play();
}

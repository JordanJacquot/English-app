import type { Item } from '../../content/types';
import { shuffle } from '../../core/choices';
import type { Card } from '../../core/session';
import type { App } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { T } from '../texts';
import { band, feedbackZone, say, showNext } from './parts';

/**
 * Événement émis (il remonte) par la carte « Relier » quand elle affiche le jeu, après « C'est fait » : la séance
 * tourne alors l'écran à l'horizontale, resserre son en-tête et y place le lien « Passer ce jeu » (`detail.skip`),
 * pour qu'il ne prenne pas une rangée sous le jeu. Le retour à la verticale est l'affaire de la séance.
 */
export const GAME_LANDSCAPE = 'jeu-horizontal';

export interface GameLandscapeDetail {
  skip: HTMLButtonElement;
  /** À appeler quand le jeu n'est plus affiché : retire ses écouteurs posés sur la fenêtre. */
  dispose: () => void;
}

/** Jamais moins de paires que cela, même sur un écran très bas. */
const MIN_PAIRS = 3;
/** Le temps pour qu'un trait qui ne relie pas une paire s'efface, en millisecondes. */
const FADE_DELAY = 400;
/** Distance du doigt, en pixels, à partir de laquelle un appui devient un tracé. */
const DRAG_START = 8;

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Combien de paires afficher : `shown` paires sont affichées, `overflow` est ce qui dépasse en bas de l'écran
 * (négatif s'il reste de la place) et `pitch` l'écart entre deux rangées. Jamais moins de 3, jamais plus que le
 * groupe ; sans mesure (rien n'est encore dessiné), on ne change rien.
 */
export function pairsThatFit(shown: number, total: number, overflow: number, pitch: number): number {
  if (!(pitch > 0)) return shown;
  const n = overflow > 0 ? shown - Math.ceil(overflow / pitch) : shown + Math.floor(-overflow / pitch);
  return Math.max(Math.min(MIN_PAIRS, total), Math.min(total, n));
}

type Side = 'en' | 'fr';

interface Word {
  side: Side;
  item: Item;
  button: HTMLButtonElement;
  dot: HTMLElement;
  text: HTMLElement;
}

/** Les deux colonnes mélangées chacune de son côté, jamais toutes les paires déjà en face l'une de l'autre. */
function unaligned(left: Item[], right: Item[]): Item[] {
  if (right.length < 2 || right.some((it, i) => it.id !== left[i].id)) return right;
  return [...right.slice(1), right[0]];
}

/**
 * Relier, jeu non noté, téléphone tenu en largeur. D'abord l'écran « Tourne ton téléphone » ; à « C'est fait », le
 * jeu : les mots anglais à gauche, leurs traductions à droite, mélangés, chacun avec un gros point. On relie en
 * traçant un trait du doigt d'un mot à l'autre, ou en touchant un mot puis l'autre. Une bonne paire garde son trait
 * vert ; une mauvaise s'efface, sans message. Toucher un mot anglais (ou partir de lui) le fait entendre. Tout
 * relié : bravo et « Suivant ». « Passer ce jeu » est toujours là ; le jeu compte alors comme fait.
 * Ce qui décide d'une paire ne dépend que des mots touchés, jamais de la position des traits.
 */
export function render(
  app: App,
  root: HTMLElement,
  card: Card,
  onAnswer: (correct: boolean) => void,
  onNext: () => void,
): void {
  const pairs = card.group ?? [card.item];
  let finished = false;
  let started = false;

  const skip = button({ class: 'lien passer', text: T.games.skip }, () => {
    if (finished) return;
    finished = true;
    onAnswer(true);
    onNext();
  });

  const turned = button(
    { class: 'bouton bouton-principal' },
    () => {
      if (started || finished || !root.isConnected) return;
      started = true;
      // La vie du jeu : ses écouteurs sur la fenêtre partent avec lui (fin du jeu, ou carte quittée).
      const life = new AbortController();
      root.replaceChildren();
      root.dispatchEvent(
        new CustomEvent<GameLandscapeDetail>(GAME_LANDSCAPE, {
          bubbles: true,
          detail: { skip, dispose: () => life.abort() },
        }),
      );
      play(app, root, pairs, skip, life, () => finished, () => {
        finished = true;
        onAnswer(true);
      }, onNext);
    },
    [el('span', { class: 'bouton-titre', text: T.games.turnDone })],
  );

  root.append(
    el('div', { class: 'carte intro-carte relier-tourne' }, [
      el('div', { class: 'intro-dessin' }, [icon('rotate')]),
      el('h2', { class: 'sous-titre', text: T.games.turnTitle }),
      el('p', { class: 'texte', text: T.games.turnText }),
    ]),
    el('div', { class: 'intro-bas' }, [turned]),
    skip,
  );
  turned.focus({ preventScroll: true });
}

/** Le jeu lui-même, dans `root` vidé. `isOver` : le jeu a été passé ou fini ; `onDone` : tout est relié. */
function play(
  app: App,
  root: HTMLElement,
  pairs: Item[],
  skip: HTMLButtonElement,
  life: AbortController,
  isOver: () => boolean,
  onDone: () => void,
  onNext: () => void,
): void {
  const zone = feedbackZone();
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'relier-traits');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const board = el('div', { class: 'relier', attrs: { role: 'group', 'aria-label': T.games.board } });
  const left = shuffle(pairs, app.rng);
  const right = shuffle(pairs, app.rng);
  let count = pairs.length;
  let words: Word[] = [];
  const found = new Set<string>();
  /** Les traits des paires trouvées, redessinés quand l'écran change de taille. */
  const kept: { line: SVGLineElement; en: Word; fr: Word }[] = [];
  let selected: Word | null = null;
  let drag: { word: Word; pointer: number; x: number; y: number; line: SVGLineElement | null } | null = null;
  /**
   * Un appui du doigt est traité au lever du doigt ; le clic que le navigateur envoie ensuite (sur le mot ou ailleurs)
   * ne doit rien refaire. Remis à zéro par ce clic, au prochain appui, ou par une touche du clavier.
   */
  let pointerDone = false;

  function makeWord(item: Item, side: Side): Word {
    const dot = el('span', { class: 'relier-point', attrs: { 'aria-hidden': 'true' } });
    const text = el('span', { class: 'relier-texte', text: side === 'en' ? item.en : fr(item.fr) });
    const b = button(
      { class: `bouton relier-mot relier-${side}`, attrs: { lang: side, 'aria-pressed': 'false' } },
      () => {
        if (pointerDone) return;
        tap(word);
      },
      side === 'en' ? [text, dot] : [dot, text],
    );
    const word: Word = { side, item, button: b, dot, text };
    return word;
  }

  /** Dessine les rangées : les `count` premières paires, chaque colonne dans son ordre mélangé. */
  function build(): void {
    const shown = new Set(pairs.slice(0, count).map((i) => i.id));
    const l = left.filter((i) => shown.has(i.id));
    const r = unaligned(l, right.filter((i) => shown.has(i.id)));
    words = [];
    const rows: HTMLElement[] = [];
    l.forEach((item, i) => {
      const e = makeWord(item, 'en');
      const f = makeWord(r[i], 'fr');
      words.push(e, f);
      rows.push(e.button, f.button);
    });
    board.replaceChildren(svg, ...rows);
    selected = null;
  }

  const wordOf = (target: EventTarget | null): Word | undefined => {
    const b = target instanceof Element ? target.closest('.relier-mot') : null;
    return words.find((w) => w.button === b);
  };

  function select(w: Word | null): void {
    selected = w;
    for (const x of words) x.button.setAttribute('aria-pressed', String(x === w));
  }

  function tap(w: Word): void {
    // Pendant un tracé, un autre doigt ne fait rien.
    if (isOver() || found.has(w.item.id) || drag?.line) return;
    if (w.side === 'en') say(app, w.item.en);
    if (selected === w) select(null);
    else if (selected === null || selected.side === w.side) select(w);
    else {
      const other = selected;
      select(null);
      attempt(other, w);
    }
  }

  /** Centre d'un point, dans le repère du calque des traits. */
  function center(dot: HTMLElement): { x: number; y: number } {
    const d = dot.getBoundingClientRect();
    const o = svg.getBoundingClientRect();
    return { x: d.left + d.width / 2 - o.left, y: d.top + d.height / 2 - o.top };
  }

  function setEnd(line: SVGLineElement, end: 1 | 2, p: { x: number; y: number }): void {
    line.setAttribute(`x${end}`, String(p.x));
    line.setAttribute(`y${end}`, String(p.y));
  }

  function newLine(kind: string, from: HTMLElement): SVGLineElement {
    const line = document.createElementNS(SVG, 'line');
    line.setAttribute('class', `relier-trait relier-${kind}`);
    const p = center(from);
    setEnd(line, 1, p);
    setEnd(line, 2, p);
    svg.append(line);
    return line;
  }

  /** Essaie la paire : juste, le trait reste et les deux mots se ferment ; sinon le trait s'efface, sans message. */
  function attempt(a: Word, b: Word): void {
    const en = a.side === 'en' ? a : b;
    const frWord = a.side === 'en' ? b : a;
    if (en.item.id === frWord.item.id) {
      const line = newLine('juste', en.dot);
      setEnd(line, 2, center(frWord.dot));
      kept.push({ line, en, fr: frWord });
      found.add(en.item.id);
      for (const w of [en, frWord]) {
        w.button.classList.add('etat-juste');
        w.button.disabled = true;
        w.button.setAttribute('aria-pressed', 'false');
        w.text.append(icon('check'));
      }
      if (found.size === count) end();
      return;
    }
    const line = newLine('faux', en.dot);
    setEnd(line, 2, center(frWord.dot));
    setTimeout(() => line.remove(), FADE_DELAY);
  }

  function end(): void {
    onDone();
    life.abort();
    skip.remove();
    // Le bravo et « Suivant » prennent la place du jeu : l'écran tenu en largeur ne défile jamais.
    board.remove();
    const shown = band(true, T.games.matchDone);
    zone.replaceChildren(shown);
    showNext(shown, onNext);
  }

  /** Abandonne le geste en cours, s'il y en a un : son trait disparaît, et le mot qu'il avait choisi est lâché. */
  function dropDrag(): void {
    if (drag?.line) {
      drag.line.remove();
      select(null);
    }
    drag = null;
  }

  // Tracer du doigt : un appui sur un mot (ou son point) part de son point ; le trait suit le doigt ; lâché sur un
  // mot de l'autre colonne, la paire est essayée ; lâché ailleurs, le trait disparaît.
  // Un appui simple est traité ici, au lever du doigt, sans dépendre de l'endroit où le navigateur envoie le clic.
  // Le pointeur n'est capturé que quand un tracé commence vraiment.
  // Un nouvel appui repart toujours de zéro : un geste dont le lâcher s'est perdu (souris ou stylet sorti du jeu)
  // ne bloque jamais la suite.
  board.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    pointerDone = false;
    dropDrag();
    const w = wordOf(e.target);
    if (!w || isOver() || found.has(w.item.id)) return;
    drag = { word: w, pointer: e.pointerId, x: e.clientX, y: e.clientY, line: null };
  });

  // Lâché hors du jeu, sans capture (le geste n'était pas encore un tracé) : le jeu ne le reçoit pas, la fenêtre si.
  // Le geste est abandonné, sans rien choisir. Ces écouteurs partent avec le jeu.
  const endOutside = (e: PointerEvent): void => {
    if (drag === null || e.pointerId !== drag.pointer) return;
    if (e.target instanceof Node && board.contains(e.target)) return;
    dropDrag();
  };
  window.addEventListener('pointerup', endOutside, { signal: life.signal });
  window.addEventListener('pointercancel', endOutside, { signal: life.signal });
  // Seule la perte de la capture du jeu lui-même abandonne le tracé. Au téléphone, le mot touché perd sa capture
  // implicite au moment où le jeu prend la sienne, et cet événement remonte jusqu'ici : il est ignoré.
  board.addEventListener('lostpointercapture', (e) => {
    if (e.target === board && drag !== null && e.pointerId === drag.pointer) dropDrag();
  });

  // Le clic après un appui du doigt, sur un mot (après son propre écouteur) ou sur le jeu : il ne compte plus.
  board.addEventListener('click', () => {
    pointerDone = false;
  });
  board.addEventListener('keydown', () => {
    pointerDone = false;
  });

  board.addEventListener('pointermove', (e) => {
    if (drag === null || e.pointerId !== drag.pointer) return;
    if (drag.line === null) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START) return;
      try {
        board.setPointerCapture(e.pointerId);
      } catch {
        // Sans capture, le tracé marche tant que le doigt reste sur le jeu.
      }
      drag.line = newLine('en-cours', drag.word.dot);
      select(drag.word);
      if (drag.word.side === 'en') say(app, drag.word.item.en);
    }
    const o = svg.getBoundingClientRect();
    setEnd(drag.line, 2, { x: e.clientX - o.left, y: e.clientY - o.top });
  });

  board.addEventListener('pointerup', (e) => {
    if (drag === null || e.pointerId !== drag.pointer) return;
    const { word, line } = drag;
    drag = null;
    pointerDone = true;
    if (line === null) {
      // Un simple appui du doigt.
      tap(word);
      return;
    }
    line.remove();
    select(null);
    const target = wordOf(document.elementFromPoint(e.clientX, e.clientY));
    if (target && target.side !== word.side && !found.has(target.item.id) && !isOver()) attempt(word, target);
  });

  board.addEventListener('pointercancel', dropDrag);

  /**
   * Garde le jeu dans l'écran sans défilement : tant que rien n'est relié, on enlève des paires si le bas dépasse
   * (ou on en remet s'il reste de la place, après la rotation de l'écran). Les traits suivent leurs points.
   */
  function fit(): void {
    if (found.size > 0 || isOver()) return;
    const ens = words.filter((w) => w.side === 'en');
    if (ens.length < 2) return;
    const pitch = ens[1].button.getBoundingClientRect().top - ens[0].button.getBoundingClientRect().top;
    const page = root.closest<HTMLElement>('.ecran');
    const padding = page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0;
    const overflow = board.getBoundingClientRect().bottom + window.scrollY + padding - window.innerHeight;
    const n = pairsThatFit(count, pairs.length, overflow, pitch);
    if (n !== count) {
      count = n;
      build();
    }
  }

  function redraw(): void {
    for (const k of kept) {
      setEnd(k.line, 1, center(k.en.dot));
      setEnd(k.line, 2, center(k.fr.dot));
    }
  }

  function onResize(): void {
    if (!board.isConnected) {
      life.abort();
      return;
    }
    fit();
    redraw();
  }

  build();
  root.append(board);
  // La séance a placé « Passer ce jeu » dans son en-tête ; sinon il reste sous le jeu.
  if (!skip.isConnected) root.append(skip);
  root.append(zone);
  fit();
  window.addEventListener('resize', onResize, { signal: life.signal });
}

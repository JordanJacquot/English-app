import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { planDaily, type Card, type CardType, type SessionPlan } from '../../src/core/session';
import type { ItemState } from '../../src/core/srs';
import { allLessons, findItem } from '../../src/content';
import type { Item } from '../../src/content/types';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { fakeOrientation, type FakeOrientation } from '../helpers/fake-orientation';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { seeded } from '../helpers/rng';
import { flush, playSessionToEnd } from '../helpers/play';
import { fr } from '../../src/ui/dom';
import { T } from '../../src/ui/texts';
import { hasIntro } from '../../src/ui/cards/intro';
import { pairsThatFit } from '../../src/ui/cards/match';
import { setAutoNextDelays } from '../../src/ui/screens/session';

const TODAY = '2026-12-01';
const now = () => new Date(2026, 11, 1, 10, 0, 0);

let root: HTMLElement;
let voice: FakeVoice;
let store: MemoryStore;
let orientation: FakeOrientation;

beforeEach(() => {
  document.documentElement.className = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  voice = fakeVoice();
  store = memoryStore();
  orientation = fakeOrientation();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function item(id: string): Item {
  const found = findItem(id);
  if (!found) throw new Error(`élément inconnu : ${id}`);
  return found;
}

const HELLO = item('t1-l1-hello');
const GOODBYE = item('t1-l1-goodbye');
const GOOD_EVENING = item('t1-l1-good-evening');
const GOOD_NIGHT = item('t1-l1-good-night');
const FINE = item('t1-l1-fine');
const THANK_YOU = item('t1-l2-thank-you');
const SORRY = item('t1-l2-sorry');

const MATCH_GROUP = [HELLO, GOODBYE, GOOD_EVENING, GOOD_NIGHT, FINE];
const MEMORY_GROUP = [HELLO, GOODBYE, THANK_YOU, SORRY];
const matchCard = (group: Item[] = MATCH_GROUP): Card => ({ type: 'match', item: group[0], choices: [], group });
const memoryCard = (group: Item[] = MEMORY_GROUP): Card => ({ type: 'memory', item: group[0], choices: [], group });
const trueCard = (it: Item): Card => ({ type: 'truefalse', item: it, choices: [it.fr] });

const ALL_SEEN = ['truefalse', 'gap', 'spell', 'match', 'memory'];
const dueState = (level: ItemState['level']): ItemState => ({ level, due: TODAY, known: false, misses: 0, last: null });

function learned(items: Item[], seenIntros: string[] = ALL_SEEN): Progress {
  const p = emptyProgress();
  for (const it of items) p.items[it.id] = dueState(3);
  p.seenIntros = [...seenIntros];
  return p;
}

function plan(cards: Card[]): SessionPlan {
  return { kind: 'daily', scored: true, lessonId: null, cards };
}

async function start(p?: Progress): Promise<App> {
  if (p) await saveProgress(store, p);
  return startApp(root, { voice, store, rng: seeded(1), now, orientation });
}

async function open(cards: Card[], p: Progress = learned([...MATCH_GROUP, ...MEMORY_GROUP])): Promise<App> {
  const app = await start(p);
  orientation.calls.length = 0;
  app.go({ name: 'session', plan: plan(cards) });
  await flush();
  return app;
}

function buttons(): HTMLButtonElement[] {
  return [...root.querySelectorAll('button')];
}

function findButton(text: string): HTMLButtonElement | undefined {
  return buttons().find((b) => (b.textContent ?? '').trim() === text || b.getAttribute('aria-label') === text);
}

function button(text: string): HTMLButtonElement {
  const b = findButton(text);
  if (!b) throw new Error(`pas de bouton « ${text} » : ${buttons().map((x) => x.textContent).join(' | ')}`);
  return b;
}

const onDone = (): boolean => root.querySelector('.ecran.fin') !== null;
const onHome = (): boolean => root.querySelector('.ecran.accueil') !== null;
const shownType = (): string | undefined => root.querySelector<HTMLElement>('[data-carte]')?.dataset.carte;
const band = (): HTMLElement | null => root.querySelector<HTMLElement>('[data-carte] .bandeau');
const main = (): HTMLElement => root.querySelector<HTMLElement>('main')!;

function setVisibility(state: 'hidden' | 'visible'): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  // Rend au document sa visibilité d'origine.
  delete (document as unknown as Record<string, unknown>).visibilityState;
});

// ---------- Relier ----------

/** Les mots du jeu Relier, d'un côté, dans l'ordre affiché (de haut en bas). */
function words(side: 'en' | 'fr'): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>(`.relier .relier-${side}`)];
}
const wordText = (b: HTMLButtonElement): string => b.querySelector('.relier-texte')!.textContent ?? '';
function en(it: Item): HTMLButtonElement {
  const b = words('en').find((x) => wordText(x) === it.en);
  if (!b) throw new Error(`pas de mot anglais « ${it.en} »`);
  return b;
}
function frWord(it: Item): HTMLButtonElement {
  const b = words('fr').find((x) => wordText(x) === fr(it.fr));
  if (!b) throw new Error(`pas de mot français « ${it.fr} »`);
  return b;
}
const lines = (kind: 'juste' | 'faux' | 'en-cours'): Element[] => [
  ...root.querySelectorAll(`.relier-traits .relier-${kind}`),
];
const pressed = (b: HTMLButtonElement): boolean => b.getAttribute('aria-pressed') === 'true';
const done = (b: HTMLButtonElement): boolean => b.disabled && b.classList.contains('etat-juste');

async function openMatch(group: Item[] = MATCH_GROUP): Promise<App> {
  const app = await open([matchCard(group)]);
  button(T.games.turnDone).click();
  await flush();
  return app;
}

describe('Relier : l’écran « Tourne ton téléphone »', () => {
  it('un dessin, la phrase, « C’est fait » et « Passer ce jeu » ; rien ne tourne encore', async () => {
    await open([matchCard()]);
    expect(shownType()).toBe('match');
    const step = root.querySelector('.relier-tourne')!;
    expect(step).not.toBeNull();
    expect(step.querySelector('svg[data-icone="rotate"]')).not.toBeNull();
    expect(step.textContent).toContain(T.games.turnTitle);
    expect(button(T.games.turnDone).classList.contains('bouton-principal')).toBe(true);
    expect(button(T.games.skip).classList.contains('lien')).toBe(true);
    expect(root.querySelector('.relier')).toBeNull();
    expect(orientation.calls).toEqual([]);
    expect(main().classList.contains('seance-relier')).toBe(false);
  });

  it('« C’est fait » : l’écran passe à l’horizontale, puis le jeu ; en-tête compact', async () => {
    await open([matchCard()]);
    const ok = button(T.games.turnDone);
    ok.click();
    ok.click();
    await flush();
    expect(orientation.calls).toEqual(['landscape']);
    expect(root.querySelector('.relier')).not.toBeNull();
    expect(root.querySelector('.relier-tourne')).toBeNull();
    expect(main().classList.contains('seance-relier')).toBe(true);
    // La croix et la barre restent sur une seule rangée.
    expect(root.querySelector('.seance-haut .fermer')).not.toBeNull();
    expect(root.querySelector('.seance-haut .barre')).not.toBeNull();
  });

  it('la présentation « Nouveau jeu » vient d’abord, la première fois', async () => {
    await open([matchCard()], learned(MATCH_GROUP, ['truefalse']));
    expect(root.querySelector<HTMLElement>('[data-intro]')!.dataset.intro).toBe('match');
    button(T.intro.ok).click();
    await flush();
    expect(root.querySelector('.relier-tourne')).not.toBeNull();
    expect((await loadProgress(store)).seenIntros).toContain('match');
    expect(orientation.calls).toEqual([]);
  });
});

describe('Relier : le jeu', () => {
  it('anglais à gauche, français à droite, chacun avec un point, dans le désordre', async () => {
    await openMatch();
    expect(words('en').map(wordText).sort()).toEqual(MATCH_GROUP.map((i) => i.en).sort());
    expect(words('fr').map(wordText).sort()).toEqual(MATCH_GROUP.map((i) => fr(i.fr)).sort());
    for (const b of [...words('en'), ...words('fr')]) {
      expect(b.querySelector('.relier-point')).not.toBeNull();
      expect(b.disabled).toBe(false);
    }
    // Le point anglais au bord intérieur (après le mot), le point français avant le mot.
    expect(words('en')[0].lastElementChild!.classList.contains('relier-point')).toBe(true);
    expect(words('fr')[0].firstElementChild!.classList.contains('relier-point')).toBe(true);
    expect(words('en')[0].getAttribute('lang')).toBe('en');
    expect(words('fr')[0].getAttribute('lang')).toBe('fr');
    // Jamais toutes les paires déjà en face l'une de l'autre.
    const enOrder = words('en').map(wordText);
    const frOrder = words('fr').map(wordText);
    expect(enOrder.every((e, i) => fr(MATCH_GROUP.find((x) => x.en === e)!.fr) === frOrder[i])).toBe(false);
    expect(root.querySelector('.relier svg.relier-traits')).not.toBeNull();
    expect(button(T.games.skip)).toBeDefined();
  });

  it('jamais aligné, quelle que soit la graine', async () => {
    await saveProgress(store, learned(MATCH_GROUP));
    for (let s = 1; s <= 12; s++) {
      document.body.innerHTML = '<div id="app"></div>';
      root = document.getElementById('app')!;
      const app = await startApp(root, { voice, store, rng: seeded(s), now, orientation });
      app.go({ name: 'session', plan: plan([matchCard()]) });
      button(T.games.turnDone).click();
      const frOrder = words('fr').map(wordText);
      const aligned = words('en').every((b, i) => fr(MATCH_GROUP.find((x) => x.en === wordText(b))!.fr) === frOrder[i]);
      expect(aligned, `graine ${s}`).toBe(false);
    }
  });

  it('toucher un mot anglais le fait entendre et le choisit ; le retoucher le lâche', async () => {
    await openMatch();
    const hello = en(HELLO);
    hello.click();
    expect(pressed(hello)).toBe(true);
    expect(voice.spoken()).toEqual(['Hello']);
    hello.click();
    expect(pressed(hello)).toBe(false);
    expect(voice.spoken()).toEqual(['Hello', 'Hello']);
  });

  it('toucher un autre mot du même côté déplace le choix ; un mot français ne parle pas', async () => {
    await openMatch();
    frWord(HELLO).click();
    expect(pressed(frWord(HELLO))).toBe(true);
    frWord(GOODBYE).click();
    expect(pressed(frWord(HELLO))).toBe(false);
    expect(pressed(frWord(GOODBYE))).toBe(true);
    expect(voice.spoken()).toEqual([]);
  });

  it('appui puis appui, bonne paire : le trait reste, les deux mots inactifs avec une coche', async () => {
    await openMatch();
    en(HELLO).click();
    frWord(HELLO).click();
    expect(lines('juste')).toHaveLength(1);
    expect(done(en(HELLO))).toBe(true);
    expect(done(frWord(HELLO))).toBe(true);
    expect(en(HELLO).querySelector('svg[data-icone="check"]')).not.toBeNull();
    expect(frWord(HELLO).querySelector('svg[data-icone="check"]')).not.toBeNull();
    expect(pressed(en(HELLO))).toBe(false);
    expect(band()).toBeNull();
  });

  it('le français d’abord, puis l’anglais : marche aussi', async () => {
    await openMatch();
    frWord(GOODBYE).click();
    en(GOODBYE).click();
    expect(done(en(GOODBYE))).toBe(true);
    expect(voice.spoken()).toEqual(['Goodbye']);
  });

  it('mauvaise paire : le trait ambre s’efface en 400 ms, les mots redeviennent normaux, aucun message', async () => {
    await openMatch();
    vi.useFakeTimers();
    en(HELLO).click();
    frWord(GOODBYE).click();
    expect(lines('faux')).toHaveLength(1);
    expect(pressed(en(HELLO))).toBe(false);
    expect(pressed(frWord(GOODBYE))).toBe(false);
    expect(en(HELLO).disabled).toBe(false);
    expect(frWord(GOODBYE).disabled).toBe(false);
    expect(en(HELLO).classList.contains('etat-faux')).toBe(false);
    expect(root.querySelector('[data-carte] .retour')!.textContent).toBe('');
    await vi.advanceTimersByTimeAsync(399);
    expect(lines('faux')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(lines('faux')).toHaveLength(0);
    expect(voice.spoken()).toEqual(['Hello']);
  });

  it('un mot déjà relié ne réagit plus', async () => {
    await openMatch();
    en(HELLO).click();
    frWord(HELLO).click();
    en(HELLO).click();
    frWord(HELLO).click();
    expect(lines('juste')).toHaveLength(1);
    expect(root.querySelectorAll('.relier [aria-pressed="true"]')).toHaveLength(0);
  });

  it('un mot choisi et un mot relié ne se ressemblent pas : seul le relié porte la coche et l’état juste', async () => {
    await openMatch();
    en(HELLO).click();
    frWord(HELLO).click();
    en(GOODBYE).click();
    const chosen = en(GOODBYE);
    expect(pressed(chosen)).toBe(true);
    expect(chosen.querySelector('[data-icone="check"]')).toBeNull();
    expect(chosen.classList.contains('etat-juste')).toBe(false);
    for (const b of [en(HELLO), frWord(HELLO)]) {
      expect(done(b)).toBe(true);
      expect(pressed(b)).toBe(false);
      expect(b.querySelector('[data-icone="check"]')).not.toBeNull();
    }
  });

  it('toutes les paires : bravo, « Suivant », puis la fin ; aucun niveau ne change', async () => {
    const p = learned(MATCH_GROUP);
    await open([matchCard()], p);
    button(T.games.turnDone).click();
    for (const it of MATCH_GROUP.slice(0, -1)) {
      en(it).click();
      frWord(it).click();
    }
    expect(lines('juste')).toHaveLength(4);
    en(FINE).click();
    frWord(FINE).click();
    // Le bravo prend la place du jeu, pour ne jamais faire défiler l'écran tenu en largeur.
    expect(root.querySelector('.relier')).toBeNull();
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    expect(band()!.textContent).toContain(T.games.matchDone);
    expect(findButton(T.games.skip)).toBeUndefined();
    const next = button(T.cards.next);
    expect(document.activeElement).toBe(next);
    expect(orientation.calls).toEqual(['landscape']);
    next.click();
    next.click();
    await flush();
    expect(onDone()).toBe(true);
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
    const saved = await loadProgress(store);
    for (const it of MATCH_GROUP) expect(saved.items[it.id]).toEqual(p.items[it.id]);
    expect(saved.lastDailyDone).toBe(TODAY);
  });
});

describe('Relier : tracer du doigt', () => {
  type Box = { left: number; top: number; width: number; height: number };
  let boxes: Map<Element, Box>;

  /** Positions des points et du calque : le reste du document n'a pas de taille (happy-dom). */
  function layout(): void {
    boxes = new Map();
    const svg = root.querySelector('.relier-traits')!;
    boxes.set(svg, { left: 10, top: 20, width: 600, height: 300 });
    words('en').forEach((b, i) => boxes.set(b.querySelector('.relier-point')!, { left: 200, top: 30 + i * 60, width: 20, height: 20 }));
    words('fr').forEach((b, i) => boxes.set(b.querySelector('.relier-point')!, { left: 400, top: 30 + i * 60, width: 20, height: 20 }));
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const b = boxes.get(this) ?? { left: 0, top: 0, width: 0, height: 0 };
      return {
        ...b,
        x: b.left,
        y: b.top,
        right: b.left + b.width,
        bottom: b.top + b.height,
        toJSON: () => b,
      } as DOMRect;
    });
  }

  function pointer(type: string, target: Element, x: number, y: number): void {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, clientX: x, clientY: y, button: 0 }),
    );
  }

  function releaseOver(target: Element | null): void {
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(target);
  }

  const coords = (l: Element): number[] => ['x1', 'y1', 'x2', 'y2'].map((a) => Number(l.getAttribute(a)));

  it('le trait part du point, suit le doigt, et reste sur la bonne traduction', async () => {
    await openMatch();
    layout();
    const start = en(HELLO);
    const row = words('en').indexOf(start);
    const board = root.querySelector('.relier')!;
    pointer('pointerdown', start.querySelector('.relier-point')!, 205, 35 + row * 60);
    pointer('pointermove', board, 300, 100);
    const drawing = lines('en-cours');
    expect(drawing).toHaveLength(1);
    // Centre du point anglais, relatif au calque, jusqu'au doigt.
    expect(coords(drawing[0])).toEqual([200, 20 + row * 60, 290, 80]);
    expect(voice.spoken()).toEqual(['Hello']);
    const target = frWord(HELLO);
    releaseOver(target.querySelector('.relier-texte'));
    pointer('pointerup', board, 450, 50);
    // Le clic qui suit le tracé ne choisit rien.
    start.click();
    expect(lines('en-cours')).toHaveLength(0);
    expect(lines('juste')).toHaveLength(1);
    expect(done(start)).toBe(true);
    expect(done(target)).toBe(true);
    const fRow = words('fr').indexOf(target);
    expect(coords(lines('juste')[0])).toEqual([200, 20 + row * 60, 400, 20 + fRow * 60]);
    expect(root.querySelectorAll('.relier [aria-pressed="true"]')).toHaveLength(0);
  });

  it('lâché sur une mauvaise traduction : le trait s’efface ; lâché ailleurs : rien', async () => {
    await openMatch();
    vi.useFakeTimers();
    layout();
    const board = root.querySelector('.relier')!;
    pointer('pointerdown', frWord(GOODBYE), 410, 40);
    pointer('pointermove', board, 300, 200);
    releaseOver(en(HELLO));
    pointer('pointerup', board, 210, 40);
    expect(lines('faux')).toHaveLength(1);
    expect(lines('en-cours')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(400);
    expect(lines('faux')).toHaveLength(0);
    // Lâché dans le vide, ou sur un mot du même côté.
    pointer('pointerdown', en(FINE), 210, 40);
    pointer('pointermove', board, 300, 200);
    releaseOver(board);
    pointer('pointerup', board, 300, 200);
    pointer('pointerdown', en(FINE), 210, 40);
    pointer('pointermove', board, 300, 200);
    releaseOver(en(GOODBYE));
    pointer('pointerup', board, 210, 100);
    expect(root.querySelectorAll('.relier-traits line')).toHaveLength(0);
    expect(words('en').some((b) => b.disabled)).toBe(false);
  });

  it('un appui du doigt sans clic qui suit : le mot est choisi et dit', async () => {
    await openMatch();
    const hello = en(HELLO);
    pointer('pointerdown', hello, 205, 35);
    pointer('pointerup', hello, 205, 35);
    expect(pressed(hello)).toBe(true);
    expect(voice.spoken()).toEqual(['Hello']);
  });

  it('un appui du doigt suivi de son clic : une seule bascule', async () => {
    await openMatch();
    const hello = en(HELLO);
    pointer('pointerdown', hello, 205, 35);
    pointer('pointerup', hello, 205, 35);
    hello.click();
    expect(pressed(hello)).toBe(true);
    expect(voice.spoken()).toEqual(['Hello']);
    // L'appui suivant, au doigt aussi, relâche le mot.
    pointer('pointerdown', hello, 205, 35);
    pointer('pointerup', hello, 205, 35);
    hello.click();
    expect(pressed(hello)).toBe(false);
  });

  it('un clic seul (clavier : Entrée ou Espace) choisit le mot', async () => {
    await openMatch();
    const hello = en(HELLO);
    hello.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    hello.click();
    expect(pressed(hello)).toBe(true);
    hello.click();
    expect(pressed(hello)).toBe(false);
  });

  it('un clic envoyé au jeu lui-même après un appui : rien ne casse, le clic suivant marche', async () => {
    await openMatch();
    const board = root.querySelector<HTMLElement>('.relier')!;
    const hello = en(HELLO);
    pointer('pointerdown', hello, 205, 35);
    pointer('pointerup', board, 205, 35);
    board.click();
    expect(pressed(hello)).toBe(true);
    frWord(HELLO).click();
    expect(done(hello)).toBe(true);
  });

  it('le pointeur n’est capturé que quand un tracé commence vraiment', async () => {
    await openMatch();
    layout();
    const board = root.querySelector<HTMLElement>('.relier')!;
    const capture = vi.spyOn(board, 'setPointerCapture');
    const hello = en(HELLO);
    pointer('pointerdown', hello, 205, 35);
    pointer('pointermove', hello, 207, 36);
    pointer('pointerup', hello, 207, 36);
    expect(capture).not.toHaveBeenCalled();
    pointer('pointerdown', hello, 205, 35);
    pointer('pointermove', board, 300, 100);
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('pendant un tracé, un appui d’un autre doigt ne fait rien', async () => {
    await openMatch();
    layout();
    const board = root.querySelector<HTMLElement>('.relier')!;
    pointer('pointerdown', en(HELLO), 205, 35);
    pointer('pointermove', board, 300, 100);
    frWord(GOODBYE).click();
    frWord(HELLO).click();
    expect(root.querySelectorAll('.relier-traits .relier-juste, .relier-traits .relier-faux')).toHaveLength(0);
    expect(pressed(en(HELLO))).toBe(true);
  });

  /** Un événement de pointeur reçu par la fenêtre seule : le doigt, la souris ou le stylet lâché hors du jeu. */
  function outside(type: string, x: number, y: number): void {
    window.dispatchEvent(
      new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, clientX: x, clientY: y, button: 0 }),
    );
  }

  /** Trace du point anglais de `from` jusqu'à sa traduction `to`, lâché dessus. */
  function drawPair(from: Item, to: Item): void {
    const board = root.querySelector('.relier')!;
    const start = en(from);
    const row = words('en').indexOf(start);
    pointer('pointerdown', start.querySelector('.relier-point')!, 205, 35 + row * 60);
    pointer('pointermove', board, 300, 100);
    releaseOver(frWord(to).querySelector('.relier-texte'));
    pointer('pointerup', board, 450, 50);
  }

  it('appui sur un mot, lâché hors du jeu (souris, stylet) : ensuite appui puis appui et tracé marchent', async () => {
    await openMatch();
    layout();
    pointer('pointerdown', en(HELLO), 205, 35);
    outside('pointerup', 900, 700);
    expect(root.querySelectorAll('.relier [aria-pressed="true"]')).toHaveLength(0);
    en(GOODBYE).click();
    frWord(GOODBYE).click();
    expect(done(en(GOODBYE))).toBe(true);
    expect(pressed(en(HELLO))).toBe(false);
    drawPair(FINE, FINE);
    expect(lines('juste')).toHaveLength(2);
    expect(done(en(FINE))).toBe(true);
    expect(done(en(HELLO))).toBe(false);
    expect(pressed(en(HELLO))).toBe(false);
  });

  it.each(['pointerup', 'pointercancel'])('après un %s hors du jeu, l’appui suivant choisit son propre mot', async (type) => {
    await openMatch();
    layout();
    pointer('pointerdown', en(HELLO), 205, 35);
    outside(type, 900, 700);
    const goodbye = en(GOODBYE);
    pointer('pointerdown', goodbye, 205, 95);
    pointer('pointerup', goodbye, 205, 95);
    expect(pressed(goodbye)).toBe(true);
    expect(pressed(en(HELLO))).toBe(false);
  });

  it('un nouvel appui repart de zéro, même si un appui précédent n’a jamais été lâché', async () => {
    await openMatch();
    layout();
    pointer('pointerdown', en(HELLO), 205, 35);
    // Le lâcher s'est perdu (ni le jeu ni la fenêtre ne l'ont reçu).
    drawPair(FINE, FINE);
    expect(done(en(FINE))).toBe(true);
    expect(done(en(HELLO))).toBe(false);
  });

  it('capture du pointeur perdue pendant un tracé : le trait en cours disparaît, rien n’est choisi', async () => {
    await openMatch();
    layout();
    const board = root.querySelector('.relier')!;
    pointer('pointerdown', en(HELLO), 205, 35);
    pointer('pointermove', board, 300, 100);
    expect(lines('en-cours')).toHaveLength(1);
    board.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 }));
    expect(lines('en-cours')).toHaveLength(0);
    expect(root.querySelectorAll('.relier [aria-pressed="true"]')).toHaveLength(0);
    drawPair(GOODBYE, GOODBYE);
    expect(done(en(GOODBYE))).toBe(true);
    expect(lines('juste')).toHaveLength(1);
  });

  it('capture implicite du mot de départ perdue quand le jeu capture : le tracé continue et se termine', async () => {
    await openMatch();
    layout();
    const board = root.querySelector('.relier')!;
    const start = en(HELLO);
    pointer('pointerdown', start.querySelector('.relier-point')!, 205, 35);
    pointer('pointermove', board, 300, 100);
    expect(lines('en-cours')).toHaveLength(1);
    // Au téléphone, le mot touché perd sa capture implicite quand le jeu prend la sienne ; l'événement remonte.
    start.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 }));
    expect(lines('en-cours')).toHaveLength(1);
    expect(pressed(start)).toBe(true);
    releaseOver(frWord(HELLO).querySelector('.relier-texte'));
    pointer('pointerup', board, 450, 50);
    expect(lines('juste')).toHaveLength(1);
    expect(done(start)).toBe(true);
  });

  it('les écouteurs posés sur la fenêtre partent avec le jeu', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    await openMatch();
    const signals = add.mock.calls
      .filter(([type]) => type === 'pointerup' || type === 'pointercancel')
      .map(([, , opts]) => (opts as AddEventListenerOptions | undefined)?.signal);
    expect(signals).toHaveLength(2);
    expect(signals.every((s) => s !== undefined && !s.aborted)).toBe(true);
    button(T.session.close).click();
    expect(signals.every((s) => s!.aborted)).toBe(true);
  });

  it('un tout petit mouvement reste un appui (le clic choisit le mot)', async () => {
    await openMatch();
    layout();
    const hello = en(HELLO);
    pointer('pointerdown', hello, 205, 35);
    pointer('pointermove', hello, 207, 36);
    pointer('pointerup', hello, 207, 36);
    hello.click();
    expect(lines('en-cours')).toHaveLength(0);
    expect(pressed(hello)).toBe(true);
  });

  it('les traits trouvés suivent leurs points quand l’écran change de taille', async () => {
    await openMatch();
    layout();
    en(HELLO).click();
    frWord(HELLO).click();
    const l = lines('juste')[0];
    const before = coords(l);
    for (const [el, b] of boxes) if (el.classList.contains('relier-point')) b.top += 15;
    window.dispatchEvent(new Event('resize'));
    expect(coords(l)).toEqual([before[0], before[1] + 15, before[2], before[3] + 15]);
  });
});

describe('Relier : la place', () => {
  it('pairsThatFit : moins de paires si ça déborde, jamais moins de 3, jamais plus que le groupe', () => {
    expect(pairsThatFit(5, 5, 0, 54)).toBe(5);
    expect(pairsThatFit(5, 5, 1, 54)).toBe(4);
    expect(pairsThatFit(5, 5, 54, 54)).toBe(4);
    expect(pairsThatFit(5, 5, 55, 54)).toBe(3);
    expect(pairsThatFit(5, 5, 500, 54)).toBe(3);
    expect(pairsThatFit(4, 5, -54, 54)).toBe(5);
    expect(pairsThatFit(4, 5, -500, 54)).toBe(5);
    expect(pairsThatFit(4, 5, -53, 54)).toBe(4);
    // Taille inconnue (rien n'est encore dessiné) : on ne change rien.
    expect(pairsThatFit(5, 5, 300, 0)).toBe(5);
  });

  /**
   * Ouvre le jeu sur un écran de `height` px : l'en-tête et ses marges prennent 50 px, chaque rangée fait 48 px, tous
   * les 54 px ; « Passer ce jeu » est dans l'en-tête et ne prend aucune rangée.
   */
  async function openAtHeight(height: number): Promise<void> {
    await open([matchCard()]);
    const before = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const b = { left: 0, top: 0, width: 0, height: 0 };
      const rows = root.querySelectorAll('.relier .relier-en').length;
      if (this.classList.contains('relier-en')) {
        const i = [...root.querySelectorAll('.relier .relier-en')].indexOf(this);
        Object.assign(b, { top: 50 + i * 54, height: 48, width: 200 });
      } else if (this.classList.contains('relier')) {
        Object.assign(b, { top: 50, height: rows * 54 - 6, width: 600 });
      }
      return { ...b, x: b.left, y: b.top, right: b.left + b.width, bottom: b.top + b.height, toJSON: () => b } as DOMRect;
    });
    try {
      button(T.games.turnDone).click();
    } finally {
      if (before) Object.defineProperty(window, 'innerHeight', before);
      else delete (window as unknown as Record<string, unknown>).innerHeight;
    }
  }

  it('360 px de haut : les 5 paires tiennent, « Passer ce jeu » étant dans l’en-tête', async () => {
    await openAtHeight(360);
    expect(words('en')).toHaveLength(5);
  });

  it('écran trop bas : seulement les 4 premières paires, et le jeu finit avec elles', async () => {
    // Avec 5 paires le jeu finit à 314 px, 14 px trop bas ; avec 4, à 260 px.
    await openAtHeight(300);
    expect(words('en')).toHaveLength(4);
    expect(words('fr')).toHaveLength(4);
    const shown = MATCH_GROUP.slice(0, 4);
    expect(words('en').map(wordText).sort()).toEqual(shown.map((i) => i.en).sort());
    for (const it of shown) {
      en(it).click();
      frWord(it).click();
    }
    expect(band()!.textContent).toContain(T.games.matchDone);
  });
});

describe('Relier : « Passer ce jeu » dans l’en-tête', () => {
  const headerSkip = (): HTMLElement | null => root.querySelector('.seance-haut .passer');
  const bodySkip = (): HTMLElement | null => root.querySelector('[data-carte] .passer');

  it('sur l’écran « Tourne », sous le bouton ; pendant le jeu, à droite de la barre, sans rangée à lui', async () => {
    await open([matchCard()]);
    expect(bodySkip()).not.toBeNull();
    expect(headerSkip()).toBeNull();
    button(T.games.turnDone).click();
    expect(bodySkip()).toBeNull();
    const link = headerSkip()!;
    expect(link.textContent).toBe(T.games.skip);
    expect(link.classList.contains('lien')).toBe(true);
    expect(link.previousElementSibling!.classList.contains('barre')).toBe(true);
  });

  it('il part à la fin du jeu, et ne reste jamais sur la carte suivante', async () => {
    await open([matchCard(), trueCard(GOODBYE)]);
    button(T.games.turnDone).click();
    for (const it of MATCH_GROUP) {
      en(it).click();
      frWord(it).click();
    }
    expect(headerSkip()).toBeNull();
    button(T.cards.next).click();
    await flush();
    expect(shownType()).toBe('truefalse');
    expect(headerSkip()).toBeNull();
  });

  it('touché depuis l’en-tête : le jeu compte comme fait et la séance se termine', async () => {
    await open([matchCard()]);
    button(T.games.turnDone).click();
    headerSkip()!.click();
    await flush();
    expect(onDone()).toBe(true);
    expect(root.querySelector('.seance-haut')).toBeNull();
  });
});

describe('les mots des jeux tiennent sans être coupés', () => {
  // Calcul à 320 px de large, texte « très grand » (1rem = 27 px), mots des cartes à clamp(14px, 4.4vw, 1rem),
  // soit 14,08 px. Largeur moyenne d'un signe en gras de la police : 0,62 em au plus (estimation large).
  const FONT = Math.max(14, 0.044 * 320);
  const SIGN = 0.62 * FONT;
  // Paires cachées : page 320 - 2 x 27 de marges = 266 ; deux cartes et 13,5 d'écart : 126,25 chacune ; moins
  // 2 x 6 de marge intérieure et 2 x 2 de bordure.
  const MEMORY_ROOM = (320 - 2 * 27 - 13.5) / 2 - 12 - 4;
  // Relier, à la verticale : page 320 - 2 x 13,5 (en-tête resserré) = 293 ; passage des traits 8vw = 25,6 ; moins
  // 2 x 6 de marge, 2 x 2 de bordure, le point de 16,2 et 4 d'écart.
  const MATCH_ROOM = (320 - 2 * 13.5 - 0.08 * 320) / 2 - 12 - 4 - 16.2 - 4;

  /** Les morceaux qu'on ne peut pas couper : entre les espaces, et après un trait d'union. */
  const pieces = (text: string): string[] => text.split(' ').flatMap((w) => w.split(/(?<=-)/));

  it('le plus long morceau d’un mot de jeu tient sur une ligne, dans une carte et dans une colonne', () => {
    const words = allLessons()
      .flatMap((l) => l.items)
      .filter((i) => i.kind === 'word' && i.en.length <= 16 && i.fr.length <= 16);
    const longest = Math.max(...words.flatMap((i) => [...pieces(i.en), ...pieces(fr(i.fr))]).map((p) => p.length));
    expect(longest).toBeLessThanOrEqual(11);
    expect(longest * SIGN).toBeLessThanOrEqual(MEMORY_ROOM);
    expect(longest * SIGN).toBeLessThanOrEqual(MATCH_ROOM);
  });

  it('l’étiquette de langue d’une carte de paires reste à 1rem et tient sur une ligne', () => {
    // 1rem = 27 px au texte très grand ; l'étiquette est courte pour ne jamais être réduite.
    const tag = Math.max(T.games.tagEn.length, T.games.tagFr.length);
    expect(tag * 0.62 * 27).toBeLessThanOrEqual(MEMORY_ROOM);
  });
});

describe('Relier : retour à la verticale par chaque chemin', () => {
  it('« Suivant » vers une autre carte : verticale dès que le jeu n’est plus affiché', async () => {
    await open([matchCard(), trueCard(GOODBYE)]);
    button(T.games.turnDone).click();
    for (const it of MATCH_GROUP) {
      en(it).click();
      frWord(it).click();
    }
    button(T.cards.next).click();
    await flush();
    expect(shownType()).toBe('truefalse');
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
    expect(main().classList.contains('seance-relier')).toBe(false);
  });

  it('« Passer ce jeu » pendant le jeu : verticale, la séance se termine, le jeu compte comme fait', async () => {
    const p = learned(MATCH_GROUP);
    await open([matchCard()], p);
    button(T.games.turnDone).click();
    en(HELLO).click();
    frWord(GOODBYE).click();
    const skip = button(T.games.skip);
    skip.click();
    skip.click();
    await flush();
    expect(onDone()).toBe(true);
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
    const saved = await loadProgress(store);
    for (const it of MATCH_GROUP) expect(saved.items[it.id]).toEqual(p.items[it.id]);
  });

  it('« Passer ce jeu » sur l’écran « Tourne » : rien ne tourne, verticale assurée', async () => {
    await open([matchCard()]);
    button(T.games.skip).click();
    await flush();
    expect(onDone()).toBe(true);
    expect(orientation.calls).toEqual(['portrait']);
  });

  it('la croix pendant le jeu : verticale, retour à l’accueil', async () => {
    await open([matchCard()]);
    button(T.games.turnDone).click();
    button(T.session.close).click();
    await flush();
    expect(onHome()).toBe(true);
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
  });

  it('le retour du téléphone pendant le jeu : verticale, retour à l’accueil', async () => {
    const app = await open([matchCard()]);
    button(T.games.turnDone).click();
    app.back();
    await flush();
    expect(onHome()).toBe(true);
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
  });

  it('la croix sur l’écran « Tourne » : verticale assurée', async () => {
    await open([matchCard()]);
    button(T.session.close).click();
    await flush();
    expect(orientation.calls).toEqual(['portrait']);
  });

  it('mise en arrière-plan pendant le jeu : l’écran reste en largeur ; au retour, l’horizontale est redemandée', async () => {
    await open([matchCard()]);
    button(T.games.turnDone).click();
    en(HELLO).click();
    frWord(HELLO).click();
    setVisibility('hidden');
    expect(orientation.calls).toEqual(['landscape']);
    setVisibility('visible');
    expect(orientation.calls).toEqual(['landscape', 'landscape']);
    expect(done(en(HELLO))).toBe(true);
    expect(main().classList.contains('seance-relier')).toBe(true);
  });

  it('deux jeux Relier de suite : verticale après le premier, puis l’écran « Tourne » du second', async () => {
    const second = [THANK_YOU, SORRY, HELLO];
    await open([matchCard(), matchCard(second)]);
    button(T.games.turnDone).click();
    for (const it of MATCH_GROUP) {
      en(it).click();
      frWord(it).click();
    }
    button(T.cards.next).click();
    await flush();
    expect(shownType()).toBe('match');
    expect(root.querySelector('.relier-tourne')).not.toBeNull();
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
    expect(main().classList.contains('seance-relier')).toBe(false);
    expect(root.querySelector('.seance-haut .passer')).toBeNull();
  });

  it('un retour au premier plan après la sortie de Relier ne remet jamais l’horizontale', async () => {
    await open([matchCard(), trueCard(GOODBYE)]);
    button(T.games.turnDone).click();
    button(T.games.skip).click();
    await flush();
    expect(shownType()).toBe('truefalse');
    setVisibility('hidden');
    setVisibility('visible');
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
    button(T.session.close).click();
    await flush();
    setVisibility('hidden');
    setVisibility('visible');
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
  });

  it('après la croix pendant le jeu, un retour au premier plan ne remet pas l’horizontale', async () => {
    await open([matchCard()]);
    button(T.games.turnDone).click();
    button(T.session.close).click();
    await flush();
    setVisibility('visible');
    expect(orientation.calls).toEqual(['landscape', 'portrait']);
  });

  it('l’écouteur de taille de l’écran ne survit ni à la fin du jeu, ni à la carte quittée', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    const resizeSignals = (): AbortSignal[] =>
      add.mock.calls
        .filter(([type]) => type === 'resize')
        .map(([, , opts]) => (opts as AddEventListenerOptions | undefined)?.signal as AbortSignal);
    await open([matchCard()]);
    button(T.games.turnDone).click();
    expect(resizeSignals()).toHaveLength(1);
    expect(resizeSignals()[0].aborted).toBe(false);
    for (const it of MATCH_GROUP) {
      en(it).click();
      frWord(it).click();
    }
    expect(resizeSignals()[0].aborted).toBe(true);
    // Quittée en plein jeu, par la croix.
    await open([matchCard()]);
    button(T.games.turnDone).click();
    expect(resizeSignals()).toHaveLength(2);
    button(T.session.close).click();
    expect(resizeSignals()[1].aborted).toBe(true);
  });

  it('arrière-plan sur l’écran « Tourne » ou sur une autre carte : on ne touche pas au sens', async () => {
    await open([trueCard(GOODBYE), matchCard()]);
    setVisibility('hidden');
    setVisibility('visible');
    // Juste : la séance passe seule à la suite (ici sans attendre).
    const before = setAutoNextDelays(0, 0);
    try {
      button(T.cards.saysTrue).click();
      await flush();
    } finally {
      setAutoNextDelays(...before);
    }
    expect(shownType()).toBe('match');
    setVisibility('hidden');
    setVisibility('visible');
    expect(orientation.calls).toEqual([]);
  });

  it('au démarrage, l’appli se met à la verticale, une fois', async () => {
    await start();
    expect(orientation.calls).toEqual(['portrait']);
  });

  it('au démarrage, la verticale est demandée avant même la lecture de la progression', async () => {
    const order: string[] = [];
    const read = store.get.bind(store);
    store.get = async (key: string) => {
      order.push('lecture');
      return read(key);
    };
    const lock = orientation.lockPortrait.bind(orientation);
    orientation.lockPortrait = async () => {
      order.push('verticale');
      return lock();
    };
    await start();
    expect(order[0]).toBe('verticale');
    expect(order).toContain('lecture');
    expect(orientation.calls).toEqual(['portrait']);
  });

  it.each(['croix', 'retour'] as const)(
    '%s sur le bravo du dernier jeu : la séance est finie comme par « Suivant »',
    async (way) => {
      const p = learned(MATCH_GROUP);
      const app = await open([matchCard()], p);
      button(T.games.turnDone).click();
      for (const it of MATCH_GROUP) {
        en(it).click();
        frWord(it).click();
      }
      expect(band()!.textContent).toContain(T.games.matchDone);
      if (way === 'croix') button(T.session.close).click();
      else app.back();
      await flush();
      expect(onDone()).toBe(true);
      expect(orientation.calls).toEqual(['landscape', 'portrait']);
      const saved = await loadProgress(store);
      expect(saved.lastDailyDone).toBe(TODAY);
      for (const it of MATCH_GROUP) expect(saved.items[it.id]).toEqual(p.items[it.id]);
    },
  );
});

// ---------- Paires cachées ----------

const cards = (): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>('.memoire .memoire-carte')];
const faceUp = (b: HTMLButtonElement): boolean => b.classList.contains('retournee');
const faceText = (b: HTMLButtonElement): string => b.querySelector('.memoire-mot')?.textContent ?? '';

/** L'élément d'une carte retournée, et son côté. */
function faceOf(b: HTMLButtonElement): { it: Item; side: 'en' | 'fr' } {
  const text = faceText(b);
  const side = b.classList.contains('memoire-en') ? 'en' : 'fr';
  const it = MEMORY_GROUP.find((x) => (side === 'en' ? x.en : fr(x.fr)) === text)!;
  return { it, side };
}

/** Retourne la carte i et, si elle n'est pas trouvée par une paire, attend qu'elle se retourne. */
async function peek(i: number, j: number): Promise<void> {
  cards()[i].click();
  cards()[j].click();
  await vi.advanceTimersByTimeAsync(1_200);
}

/** Où se trouve chaque carte : on les retourne deux par deux. */
async function mapCards(): Promise<{ it: Item; side: 'en' | 'fr' }[]> {
  const out: { it: Item; side: 'en' | 'fr' }[] = [];
  for (let i = 0; i < 8; i += 2) {
    cards()[i].click();
    cards()[i + 1].click();
    out.push(faceOf(cards()[i]), faceOf(cards()[i + 1]));
    await vi.advanceTimersByTimeAsync(1_200);
  }
  return out;
}

type Faces = { it: Item; side: 'en' | 'fr' }[];

/** Le rang de la carte de cet élément, de ce côté. */
const at = (faces: Faces, it: Item, side: 'en' | 'fr'): number =>
  faces.findIndex((f) => f.it.id === it.id && f.side === side);

/** Deux paires pas encore trouvées (le relevé des cartes a pu en trouver une par hasard). */
function hiddenPairs(faces: Faces): [Item, Item] {
  const hidden = MEMORY_GROUP.filter((it) => !cards()[at(faces, it, 'en')].disabled);
  expect(hidden.length).toBeGreaterThanOrEqual(2);
  return [hidden[0], hidden[1]];
}

describe('Paires cachées', () => {
  it('huit cartes cachées, rien d’écrit dessus, et « Passer ce jeu »', async () => {
    await open([memoryCard()]);
    expect(shownType()).toBe('memory');
    expect(cards()).toHaveLength(8);
    for (const c of cards()) {
      expect(faceUp(c)).toBe(false);
      expect(c.getAttribute('aria-label')).toBe(T.games.hidden);
      expect(c.textContent).toBe('');
    }
    expect(root.querySelector('[data-carte] .surtitre')!.textContent).toBe(T.cards.titles.memory);
    expect(button(T.games.skip).classList.contains('lien')).toBe(true);
    expect(orientation.calls).toEqual([]);
  });

  it('un appui retourne la carte ; l’anglais est dit, le français non ; anglais et français se distinguent', async () => {
    await open([memoryCard()]);
    vi.useFakeTimers();
    const faces = await mapCards();
    const [x, y] = hiddenPairs(faces);
    const e = at(faces, x, 'en');
    const f = at(faces, y, 'fr');
    voice.calls.length = 0;
    cards()[e].click();
    expect(faceUp(cards()[e])).toBe(true);
    // Le nom lu par le lecteur d'écran est en toutes lettres ; l'abréviation visible lui est cachée.
    expect(cards()[e].getAttribute('aria-label')).toBe(T.games.faceEn(faces[e].it.en));
    expect(T.games.faceEn('house')).toBe('anglais : house');
    expect(faceText(cards()[e])).toBe(faces[e].it.en);
    expect(cards()[e].querySelector('.memoire-langue')!.textContent).toBe(T.games.tagEn);
    expect(cards()[e].querySelector('.memoire-langue')!.getAttribute('aria-hidden')).toBe('true');
    expect(cards()[e].querySelector('.memoire-mot')!.getAttribute('lang')).toBe('en');
    expect(voice.spoken()).toEqual([faces[e].it.en]);
    cards()[f].click();
    expect(cards()[f].classList.contains('memoire-fr')).toBe(true);
    expect(cards()[f].querySelector('.memoire-langue')!.textContent).toBe(T.games.tagFr);
    expect(cards()[f].querySelector('.memoire-langue')!.getAttribute('aria-hidden')).toBe('true');
    expect(cards()[f].getAttribute('aria-label')).toBe(T.games.faceFr(fr(faces[f].it.fr)));
    expect(T.games.faceFr('maison')).toBe('français : maison');
    expect(voice.spoken()).toEqual([faces[e].it.en]);
  });

  it('deux cartes qui vont ensemble restent visibles, en vert ; sinon elles se retournent après 1,2 s', async () => {
    await open([memoryCard()]);
    vi.useFakeTimers();
    const faces = await mapCards();
    const [x, y] = hiddenPairs(faces);
    const a = at(faces, x, 'en');
    const b = at(faces, x, 'fr');
    const c = at(faces, y, 'fr');
    const mapped = cards().filter((k) => k.disabled).length;
    // Une paire fausse : visible, puis cachée à 1,2 s.
    cards()[a].click();
    cards()[c].click();
    expect(faceUp(cards()[a]) && faceUp(cards()[c])).toBe(true);
    expect(root.querySelector('[data-carte] .retour')!.textContent).toBe('');
    await vi.advanceTimersByTimeAsync(1_199);
    expect(faceUp(cards()[a])).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(faceUp(cards()[a]) || faceUp(cards()[c])).toBe(false);
    // La bonne paire reste, en vert, inactive.
    cards()[a].click();
    cards()[b].click();
    await vi.advanceTimersByTimeAsync(2_000);
    for (const i of [a, b]) {
      expect(faceUp(cards()[i])).toBe(true);
      expect(cards()[i].classList.contains('etat-juste')).toBe(true);
      expect(cards()[i].disabled).toBe(true);
    }
    expect(cards().filter((k) => k.disabled).length).toBe(mapped + 2);
  });

  it('pendant l’attente, un troisième appui ne fait rien ; une carte visible ne se retourne pas', async () => {
    await open([memoryCard()]);
    vi.useFakeTimers();
    const faces = await mapCards();
    const [x, y] = hiddenPairs(faces);
    const a = at(faces, x, 'en');
    const c = at(faces, y, 'fr');
    const d = at(faces, y, 'en');
    cards()[a].click();
    cards()[a].click();
    expect(faceUp(cards()[a])).toBe(true);
    cards()[c].click();
    voice.calls.length = 0;
    cards()[d].click();
    expect(faceUp(cards()[d])).toBe(false);
    expect(voice.spoken()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_200);
    cards()[d].click();
    expect(faceUp(cards()[d])).toBe(true);
  });

  it('toutes les paires : bravo et « Suivant » ; aucun niveau ne change ; la fin', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const p = learned(MEMORY_GROUP);
    await open([memoryCard()], p);
    const faces = await mapCards();
    for (const it of MEMORY_GROUP) {
      const i = faces.findIndex((x) => x.it.id === it.id && x.side === 'en');
      const j = faces.findIndex((x) => x.it.id === it.id && x.side === 'fr');
      if (cards()[i].disabled) continue;
      cards()[i].click();
      cards()[j].click();
    }
    expect(band()!.textContent).toContain(T.games.memoryDone);
    expect(findButton(T.games.skip)).toBeUndefined();
    button(T.cards.next).click();
    await vi.advanceTimersByTimeAsync(10);
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    for (const it of MEMORY_GROUP) expect(saved.items[it.id]).toEqual(p.items[it.id]);
    expect(orientation.calls).toEqual([]);
  });

  it('« Passer ce jeu » : la séance se termine, rien ne change', async () => {
    const p = learned(MEMORY_GROUP);
    await open([memoryCard()], p);
    cards()[0].click();
    button(T.games.skip).click();
    await flush();
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    for (const it of MEMORY_GROUP) expect(saved.items[it.id]).toEqual(p.items[it.id]);
  });

  it('une carte quittée ne se retourne plus en arrière-plan', async () => {
    await open([memoryCard()]);
    vi.useFakeTimers();
    const faces = await mapCards();
    const [x, y] = hiddenPairs(faces);
    const a = cards()[at(faces, x, 'en')];
    const b = cards()[at(faces, y, 'fr')];
    a.click();
    b.click();
    button(T.session.close).click();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(onHome()).toBe(true);
    // La minuterie n'a plus touché aux cartes quittées : elles sont restées comme on les a laissées.
    expect(faceUp(a) && faceUp(b)).toBe(true);
    expect(a.getAttribute('aria-label')).not.toBe(T.games.hidden);
  });

  it('la présentation « Nouveau jeu » vient d’abord, la première fois', async () => {
    await open([memoryCard()], learned(MEMORY_GROUP, []));
    expect(root.querySelector<HTMLElement>('[data-intro]')!.dataset.intro).toBe('memory');
    button(T.intro.ok).click();
    await flush();
    expect(cards()).toHaveLength(8);
  });
});

describe('présentations des deux jeux', () => {
  it.each(['match', 'memory'])('%s a son écran « Nouveau jeu » : un nom, une phrase, un dessin', async (type) => {
    expect(hasIntro(type)).toBe(true);
    const game = T.intro.games[type as 'match' | 'memory'];
    expect(game.name.length).toBeGreaterThan(0);
    expect(game.text.split(/[.!?]/).filter((s) => s.trim() !== '').length).toBe(1);
    const card = type === 'match' ? matchCard() : memoryCard();
    await open([card], learned([...MATCH_GROUP, ...MEMORY_GROUP], []));
    expect(root.querySelector('[data-intro] .intro-dessin svg')).not.toBeNull();
  });
});

describe('séance du jour jusqu’au bout, jeux compris', () => {
  /** Une progression de 14 mots appris (relier et paires ouverts), le rang du jour donné. */
  function progressWith(days: number): Progress {
    const words = allLessons()
      .flatMap((l) => l.items)
      .filter((i) => i.kind === 'word' && i.en.length <= 16 && i.fr.length <= 16)
      .slice(0, 14);
    const p = emptyProgress();
    p.settings.speakCards = false;
    for (const w of words) p.items[w.id] = dueState(3);
    p.daysVisited = ['2026-11-01', '2026-11-02', '2026-11-03'].slice(0, days);
    return p;
  }

  it.each([0, 1])(
    'les paires au milieu et relier à la fin se jouent jusqu’au bout, présentations comprises, sans changer de niveau (rang %i)',
    async (days) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      voice.listening = false;
      const p = progressWith(days);
      const app = await start(p);
      const daily = planDaily(app.progress, TODAY, seeded(3));
      const games = daily.cards.filter((c) => c.type === 'match' || c.type === 'memory');
      expect(games.map((c) => c.type)).toEqual(['memory', 'match']);
      expect(daily.cards.at(-1)).toBe(games[1]);
      app.go({ name: 'session', plan: daily });
      await flush();
      const seen: string[] = [];
      await playSessionToEnd(root, { seen });
      expect(onDone()).toBe(true);
      expect(seen.filter((t) => t === 'memory' || t === 'match')).toEqual(['memory', 'match']);
      const saved = await loadProgress(store);
      expect(saved.seenIntros).toEqual(expect.arrayContaining(['memory', 'match']));
      expect(saved.lastDailyDone).toBe(TODAY);
      // Les mots des jeux ne bougent que par leurs cartes notées, jamais par les jeux.
      const scored = new Set(daily.cards.filter((c) => !games.includes(c)).map((c) => c.item.id));
      for (const it of games.flatMap((g) => g.group!)) {
        if (!scored.has(it.id)) expect(saved.items[it.id]).toEqual(p.items[it.id]);
      }
      // Relier, joué à l'horizontale à la fin, rend la verticale.
      expect(orientation.last()).toBe('portrait');
    },
  );
});

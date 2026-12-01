/// <reference types="node" />
// Les quatre cartes des situations : écouter la scène, comprendre à l'oreille, fabriquer la phrase, répondre.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { planDaily, planLesson, withoutListen, type Card, type CardType, type SessionPlan } from '../../src/core/session';
import type { ItemState } from '../../src/core/srs';
import { allLessons, findItem, tokens } from '../../src/content';
import type { Item } from '../../src/content/types';
import { findDialogue, sceneOf } from '../../src/content/dialogues';
import { PATTERNS } from '../../src/content/patterns';
import {
  buildCard,
  buildTarget,
  hearCard,
  INTRO_TYPES,
  isBuildRight,
  replyCard,
  replyRight,
  sceneCard,
} from '../../src/core/exercises';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { seeded } from '../helpers/rng';
import { flush, playSessionToEnd } from '../helpers/play';
import { fr } from '../../src/ui/dom';
import { AUTO_NEXT_MIN, setAutoNextDelays } from '../../src/ui/screens/session';
import { SCENE_PAUSE, SCENE_TURN_MIN } from '../../src/ui/cards/scene';
import { SPEECH_MAX } from '../../src/ui/cards/bubbles';
import { SPEECH_MAX as DIALOGUE_SPEECH_MAX } from '../../src/ui/screens/dialogue';
import { T } from '../../src/ui/texts';

const TODAY = '2026-12-01';
const now = () => new Date(2026, 11, 1, 10, 0, 0);

let root: HTMLElement;
let voice: FakeVoice;
let store: MemoryStore;

beforeEach(() => {
  document.documentElement.className = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  voice = fakeVoice();
  store = memoryStore();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  setAutoNextDelays();
});

function item(id: string): Item {
  const found = findItem(id);
  if (!found) throw new Error(`élément inconnu : ${id}`);
  return found;
}

const HELLO = item('t1-l1-hello');
const FINE = item('t1-l1-fine');

/** La scène de la première leçon : l'autre, elle, l'autre, elle. */
const S1 = findDialogue('t1-s1')!;
const P1 = PATTERNS.find((p) => p.id === 't1-l1-p1')!;

const dueState = (level: ItemState['level']): ItemState => ({ level, due: TODAY, known: false, misses: 0, last: null });
const SEEN = ['truefalse', 'gap', 'spell', 'match', 'memory', 'hear', 'build', 'reply'];

function learned(seenIntros: string[] = SEEN): Progress {
  const p = emptyProgress();
  p.items[HELLO.id] = dueState(2);
  p.items[FINE.id] = dueState(2);
  p.seenIntros = [...seenIntros];
  return p;
}

const recognize = (it: Item): Card => ({ type: 'recognize', item: it, choices: [it.fr, 'Au revoir', 'Bonne nuit'] });
const hear = (): Card => hearCard(P1, seeded(1));
const build = (): Card => buildCard(P1, seeded(2));
const reply = (): Card => replyCard(S1, 1, seeded(1));

function plan(cards: Card[]): SessionPlan {
  return { kind: 'daily', scored: true, lessonId: null, cards };
}

/** Ouvre une séance avec l'horloge simulée (les délais de l'appli). */
async function open(cards: Card[], p: Progress = learned()): Promise<App> {
  await saveProgress(store, p);
  const app = await startApp(root, { voice, store, rng: seeded(1), now });
  vi.useFakeTimers();
  app.go({ name: 'session', plan: plan(cards) });
  await vi.advanceTimersByTimeAsync(0);
  return app;
}

/** Démarre l'appli et attend la réponse de la voix anglaise (horloge simulée le temps de l'attente). */
async function startSettled(p: Progress): Promise<App> {
  await saveProgress(store, p);
  vi.useFakeTimers();
  try {
    const app = await startApp(root, { voice, store, rng: seeded(1), now });
    await vi.advanceTimersByTimeAsync(5_000);
    return app;
  } finally {
    vi.useRealTimers();
  }
}

const tick = (ms: number): Promise<void> => vi.advanceTimersByTimeAsync(ms).then(() => undefined);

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

function body(): HTMLElement {
  const b = root.querySelector<HTMLElement>('[data-carte]');
  if (!b) throw new Error('aucune carte affichée');
  return b;
}

const shownType = (): string | undefined => root.querySelector<HTMLElement>('[data-carte]')?.dataset.carte;
const shownElement = (): string | undefined => root.querySelector<HTMLElement>('[data-carte]')?.dataset.element;
const onDone = (): boolean => root.querySelector('.ecran.fin') !== null;
const onHome = (): boolean => root.querySelector('.ecran.accueil') !== null;
const band = (): HTMLElement | null => root.querySelector<HTMLElement>('[data-carte] .bandeau');

function choices(): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .choix')];
}

function choice(text: string): HTMLButtonElement {
  const b = choices().find((x) => (x.textContent ?? '').trim() === text);
  if (!b) throw new Error(`pas de choix « ${text} » : ${choices().map((x) => x.textContent).join(' | ')}`);
  return b;
}

const bubbles = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('[data-carte] .bulle')];

/** Une voix dont chaque phrase finit quand le test le décide ; `ends[k]` termine la k-ième phrase. */
function voiceWithEnds(): (() => void)[] {
  const ends: (() => void)[] = [];
  voice.speak = (text, { slow }) => {
    voice.calls.push({ method: 'speak', text, slow });
    return new Promise<void>((resolve) => ends.push(resolve));
  };
  return ends;
}

describe('écouter la scène', () => {
  it('les délais : 1,5 seconde au moins par réplique, 600 ms de pause, 8 secondes au plus pour la voix', () => {
    expect(SCENE_TURN_MIN).toBe(1_500);
    expect(SCENE_PAUSE).toBe(600);
    expect(SPEECH_MAX).toBe(8_000);
    // Une seule limite, partagée avec l'écran de conversation.
    expect(DIALOGUE_SPEECH_MAX).toBe(SPEECH_MAX);
  });

  it('le surtitre, le lieu et le titre, puis la première réplique en bulle, dite', async () => {
    await open([sceneCard(S1), recognize(HELLO)]);
    expect(shownType()).toBe('scene');
    const c = body();
    expect(c.querySelector('.surtitre')!.textContent).toBe(T.cards.titles.scene);
    expect(c.textContent).toContain(fr(S1.place));
    expect(c.textContent).toContain(fr(S1.title));
    expect(bubbles()).toHaveLength(1);
    const first = bubbles()[0];
    expect(first.classList.contains('bulle-autre')).toBe(true);
    expect(first.querySelector('.bulle-en')!.textContent).toBe(S1.turns[0].en);
    expect(first.querySelector('.bulle-en')!.getAttribute('lang')).toBe('en');
    expect(first.querySelector('.bulle-fr')!.textContent).toBe(fr(S1.turns[0].fr));
    expect(voice.spoken()).toEqual([S1.turns[0].en]);
    // Les bulles sont lues au fur et à mesure.
    expect(c.querySelector('.bulles')!.getAttribute('aria-live')).toBe('polite');
    // « Réécouter » et « Passer » dès le début ; « Suivant » pas encore.
    expect(findButton(T.cards.sceneReplay)).toBeDefined();
    expect(button(T.cards.skip).classList.contains('lien')).toBe(true);
    expect(findButton(T.cards.next)).toBeUndefined();
  });

  it('chaque réplique attend la fin de la précédente, puis une courte pause ; elle à droite', async () => {
    const ends = voiceWithEnds();
    await open([sceneCard(S1), recognize(HELLO)]);
    await tick(2_999);
    expect(bubbles()).toHaveLength(1);
    // La phrase finit à 2 999 ms : la suivante vient 600 ms plus tard.
    ends[0]();
    await tick(SCENE_PAUSE - 1);
    expect(bubbles()).toHaveLength(1);
    await tick(1);
    expect(bubbles()).toHaveLength(2);
    const mine = bubbles()[1];
    expect(mine.classList.contains('bulle-moi')).toBe(true);
    expect(mine.querySelector('.bulle-en')!.textContent).toBe(S1.turns[1].en);
    expect(mine.querySelector('.bulle-fr')!.textContent).toBe(fr(S1.turns[1].fr));
    expect(voice.spoken()).toEqual([S1.turns[0].en, S1.turns[1].en]);
  });

  it('une voix qui finit tout de suite : une réplique toutes les 1,5 seconde, puis « Suivant », jamais de passage seul', async () => {
    await open([sceneCard(S1), recognize(HELLO)]);
    for (let k = 1; k < S1.turns.length; k++) {
      await tick(SCENE_TURN_MIN - 1);
      expect(bubbles()).toHaveLength(k);
      await tick(1);
      expect(bubbles()).toHaveLength(k + 1);
    }
    expect(voice.spoken()).toEqual(S1.turns.map((t) => t.en));
    // La dernière réplique a aussi son temps avant « Suivant ».
    await tick(SCENE_TURN_MIN - 1);
    expect(findButton(T.cards.next)).toBeUndefined();
    await tick(1);
    const next = button(T.cards.next);
    // « Suivant » dans le cours de la page, sous les bulles ; « Passer » n'est plus là.
    expect(body().querySelector('.bulles')!.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(findButton(T.cards.skip)).toBeUndefined();
    expect(document.activeElement).toBe(next);
    await tick(10_000);
    expect(shownType()).toBe('scene');
    next.click();
    await tick(0);
    expect(shownType()).toBe('recognize');
  });

  it('une voix qui ne dit jamais avoir fini : la réplique suivante vient au bout de 8 secondes et de la pause', async () => {
    voiceWithEnds();
    await open([sceneCard(S1), recognize(HELLO)]);
    await tick(SPEECH_MAX + SCENE_PAUSE - 1);
    expect(bubbles()).toHaveLength(1);
    await tick(1);
    expect(bubbles()).toHaveLength(2);
  });

  it('sans voix anglaise : rien n’est dit, les répliques viennent toutes les 1,5 seconde, puis « Suivant »', async () => {
    voice.englishVoice = false;
    const app = await startSettled(learned());
    expect(app.hasVoice).toBe(false);
    vi.useFakeTimers();
    voice.calls = [];
    app.go({ name: 'session', plan: plan([sceneCard(S1), recognize(HELLO)]) });
    await tick(0);
    expect(shownType()).toBe('scene');
    expect(bubbles()).toHaveLength(1);
    await tick(SCENE_TURN_MIN * (S1.turns.length - 1));
    expect(bubbles()).toHaveLength(S1.turns.length);
    await tick(SCENE_TURN_MIN);
    expect(findButton(T.cards.next)).toBeDefined();
    expect(voice.spoken()).toEqual([]);
  });

  it('« Suivant » : la scène est notée comme écoutée, sans aucun mot noté', async () => {
    await open([sceneCard(S1)]);
    await tick(SCENE_TURN_MIN * S1.turns.length);
    button(T.cards.next).click();
    await tick(0);
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    expect(saved.scenesHeard).toContain(S1.id);
    expect(Object.keys(saved.items).sort()).toEqual([FINE.id, HELLO.id].sort());
  });

  it('« Réécouter » ramène le haut de la scène à l’écran', async () => {
    const calls: { el: Element; arg: unknown }[] = [];
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Element.prototype.scrollIntoView = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
      calls.push({ el: this, arg });
    };
    try {
      await open([sceneCard(S1), recognize(HELLO)]);
      await tick(SCENE_TURN_MIN * 3);
      calls.length = 0;
      button(T.cards.sceneReplay).click();
      await tick(0);
      expect(calls).toHaveLength(1);
      expect(calls[0].el).toBe(body().querySelector('.surtitre'));
      expect(calls[0].arg).toEqual({ block: 'start' });
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original);
      else delete (Element.prototype as unknown as Record<string, unknown>).scrollIntoView;
    }
  });

  it('« Réécouter » reprend la scène du début, et l’ancienne lecture ne fait plus rien', async () => {
    await open([sceneCard(S1), recognize(HELLO)]);
    await tick(SCENE_TURN_MIN);
    expect(bubbles()).toHaveLength(2);
    voice.calls = [];
    button(T.cards.sceneReplay).click();
    await tick(0);
    expect(voice.calls[0]).toEqual({ method: 'stop' });
    expect(bubbles()).toHaveLength(1);
    expect(voice.spoken()).toEqual([S1.turns[0].en]);
    await tick(SCENE_TURN_MIN - 1);
    expect(bubbles()).toHaveLength(1);
    await tick(1);
    expect(bubbles()).toHaveLength(2);
    await tick(SCENE_TURN_MIN * S1.turns.length);
    expect(bubbles()).toHaveLength(S1.turns.length);
    // Une fois la scène finie, la réécouter garde « Suivant ».
    button(T.cards.sceneReplay).click();
    await tick(0);
    expect(bubbles()).toHaveLength(1);
    expect(findButton(T.cards.next)).toBeDefined();
    await tick(SCENE_TURN_MIN * (S1.turns.length + 1));
    expect(bubbles()).toHaveLength(S1.turns.length);
    expect(findButton(T.cards.next)).toBeDefined();
  });

  it('« Passer » : la carte suivante, et la scène n’est pas notée comme écoutée', async () => {
    await open([sceneCard(S1), recognize(HELLO)]);
    const before = voice.calls.length;
    button(T.cards.skip).click();
    await tick(0);
    expect(shownType()).toBe('recognize');
    await tick(SCENE_TURN_MIN * 10);
    expect(bubbles()).toHaveLength(0);
    expect(voice.calls.slice(before).filter((c) => c.method === 'speak').map((c) => (c as { text: string }).text)).toEqual([
      HELLO.en,
    ]);
    choice(fr(HELLO.fr)).click();
    await tick(AUTO_NEXT_MIN);
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    expect(saved.scenesHeard).not.toContain(S1.id);
  });

  it('la croix pendant la scène : plus rien ne s’affiche ni n’est dit', async () => {
    await open([sceneCard(S1), recognize(HELLO)]);
    button(T.session.close).click();
    await tick(0);
    expect(onHome()).toBe(true);
    const spoken = voice.spoken().length;
    await tick(SPEECH_MAX * 3);
    expect(voice.spoken().length).toBe(spoken);
    expect(root.querySelector('.bulle')).toBeNull();
    expect((await loadProgress(store)).scenesHeard).not.toContain(S1.id);
  });

  it('pas de présentation « Nouveau jeu » pour la scène', async () => {
    await open([sceneCard(S1)], learned([]));
    expect(root.querySelector('[data-intro]')).toBeNull();
    expect(shownType()).toBe('scene');
  });
});

describe('comprendre à l’oreille', () => {
  it('la phrase est dite, jamais écrite ; deux boutons d’écoute et trois phrases françaises', async () => {
    const c = hear();
    await open([c, recognize(HELLO)]);
    expect(shownType()).toBe('hear');
    expect(body().querySelector('.surtitre')!.textContent).toBe(T.cards.titles.hear);
    expect(body().textContent).not.toContain(c.sentence!.en);
    expect(voice.spoken()).toEqual([c.sentence!.en]);
    expect(findButton(T.cards.listenAgain)!.classList.contains('bouton-son-grand')).toBe(true);
    expect(findButton(T.cards.slow)).toBeDefined();
    expect(choices().map((b) => b.textContent)).toEqual(c.choices.map(fr));
    voice.calls = [];
    button(T.cards.slow).click();
    expect(voice.calls).toEqual([{ method: 'speak', text: c.sentence!.en, slow: true }]);
    expect(body().textContent).not.toContain(c.sentence!.en);
    expect(findButton(T.cards.skip)).toBeDefined();
  });

  it('juste : la phrase s’affiche en anglais, la coche, puis la suite vient seule', async () => {
    const c = hear();
    await open([c, recognize(HELLO)]);
    choice(fr(c.sentence!.fr)).click();
    expect(choice(fr(c.sentence!.fr)).classList.contains('etat-juste')).toBe(true);
    const shown = body().querySelector('.phrase-entendue')!;
    expect(shown.textContent).toBe(c.sentence!.en);
    expect(shown.getAttribute('lang')).toBe('en');
    // La phrase est au-dessus des choix.
    expect(shown.compareDocumentPosition(choices()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    expect(findButton(T.cards.skip)).toBeUndefined();
    expect(findButton(T.cards.next)).toBeUndefined();
    await tick(AUTO_NEXT_MIN);
    expect(shownType()).toBe('recognize');
  });

  it('juste : la phrase anglaise est redite, et la suite attend la fin de cette phrase', async () => {
    const c = hear();
    const ends = voiceWithEnds();
    await open([c, recognize(HELLO)]);
    choice(fr(c.sentence!.fr)).click();
    expect(voice.spoken()).toEqual([c.sentence!.en, c.sentence!.en]);
    await tick(AUTO_NEXT_MIN);
    expect(shownType()).toBe('hear');
    ends[1]();
    await tick(0);
    expect(shownType()).toBe('recognize');
  });

  it('la ligne de la phrase anglaise a sa place dès le début : les choix ne bougent pas quand elle apparaît', async () => {
    const c = hear();
    await open([c, recognize(HELLO)]);
    const line = body().querySelector<HTMLElement>('.phrase-entendue')!;
    expect(line).not.toBeNull();
    expect(line.textContent).toBe('');
    expect(line.compareDocumentPosition(choices()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const above = (): Element[] =>
      [...body().querySelectorAll('*')].filter((n) => n.compareDocumentPosition(choices()[0]) & Node.DOCUMENT_POSITION_FOLLOWING);
    const before = above();
    choice(fr(c.sentence!.fr)).click();
    // La même ligne, remplie ; rien d'inséré au-dessus des choix.
    expect(body().querySelector('.phrase-entendue')).toBe(line);
    expect(line.textContent).toBe(c.sentence!.en);
    expect(above()).toEqual(before);
    const css = readFileSync(join(process.cwd(), 'src', 'ui', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(/\n\.phrase-entendue\s*\{([^}]*)\}/.exec(css)![1]).toMatch(/min-height:/);
  });

  it('pas tout à fait : le bon français, la phrase redite, « Suivant », et la carte revient une fois', async () => {
    const c = hear();
    await open([c, recognize(HELLO)]);
    const wrong = c.choices.find((x) => x !== c.sentence!.fr)!;
    voice.calls = [];
    choice(fr(wrong)).click();
    expect(choice(fr(wrong)).classList.contains('etat-faux')).toBe(true);
    expect(band()!.classList.contains('etat-faux')).toBe(true);
    expect(band()!.textContent).toContain(fr(c.sentence!.fr));
    expect(band()!.textContent).toContain(c.sentence!.en);
    expect(voice.spoken()).toEqual([c.sentence!.en]);
    expect(body().querySelector('.phrase-entendue')!.textContent).toBe(c.sentence!.en);
    await tick(10_000);
    expect(shownType()).toBe('hear');
    button(T.cards.next).click();
    await tick(0);
    expect(shownType()).toBe('recognize');
    choice(fr(HELLO.fr)).click();
    await tick(AUTO_NEXT_MIN);
    expect(shownType()).toBe('hear');
  });

  it('un double appui ne compte qu’une fois', async () => {
    const c = hear();
    await open([c]);
    const wrong = c.choices.find((x) => x !== c.sentence!.fr)!;
    choice(fr(wrong)).click();
    choice(fr(c.sentence!.fr)).click();
    expect(band()!.classList.contains('etat-faux')).toBe(true);
    expect(root.querySelectorAll('[data-carte] .bandeau')).toHaveLength(1);
  });

  it('« Passer » : la carte suivante, rien de noté', async () => {
    await open([hear(), recognize(HELLO)]);
    button(T.cards.skip).click();
    await tick(0);
    expect(shownType()).toBe('recognize');
  });
});

describe('fabriquer la phrase', () => {
  const tiles = (): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .banque .mot')];
  const placed = (): string[] =>
    [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .phrase-ordre .mot')].map((b) => b.textContent ?? '');
  const tile = (w: string): HTMLButtonElement => {
    const t = tiles().find((b) => b.textContent === w);
    if (!t) throw new Error(`pas d’étiquette « ${w} »`);
    return t;
  };

  it('le français en grand, la ligne vide, les étiquettes (celles de la phrase et deux en trop), « Valider » éteint', async () => {
    const c = build();
    await open([c, recognize(HELLO)]);
    expect(shownType()).toBe('build');
    expect(body().querySelector('.surtitre')!.textContent).toBe(T.cards.titles.build);
    expect(body().querySelector('.carte-mot .vedette-fr')!.textContent).toBe(fr(c.sentence!.fr));
    expect(root.querySelector('[data-carte] .phrase-ordre')).not.toBeNull();
    expect(placed()).toEqual([]);
    expect(tiles().map((b) => b.textContent)).toEqual(c.choices);
    expect(tiles().length).toBe(buildTarget(c).length + 2);
    for (const t of tiles()) expect(t.getAttribute('lang')).toBe('en');
    expect(button(T.cards.validate).disabled).toBe(true);
    // Rien n'est dit avant la réponse : ce serait la donner.
    expect(voice.spoken()).toEqual([]);
    expect(findButton(T.cards.skip)).toBeDefined();
  });

  it('un appui pose l’étiquette au bout de la phrase, un appui sur une étiquette posée la rend', async () => {
    const c = build();
    await open([c]);
    const [a, b] = buildTarget(c);
    tile(a).click();
    expect(placed()).toEqual([a]);
    expect(button(T.cards.validate).disabled).toBe(false);
    tile(b).click();
    expect(placed()).toEqual([a, b]);
    expect(tiles().some((t) => t.textContent === a)).toBe(false);
    [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .phrase-ordre .mot')][0].click();
    expect(placed()).toEqual([b]);
    expect(tiles().some((t) => t.textContent === a)).toBe(true);
    [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .phrase-ordre .mot')][0].click();
    expect(placed()).toEqual([]);
    expect(button(T.cards.validate).disabled).toBe(true);
  });

  it('au clavier : après un appui, le focus va à l’étiquette suivante encore libre, ou suit l’étiquette rendue', async () => {
    const c = build();
    await open([c]);
    const words = c.choices;
    const first = tile(words[0]);
    first.click();
    // L'étiquette posée a quitté la réserve : le focus va à la suivante, à sa place d'avant.
    expect(document.activeElement).toBe(tile(words[1]));
    tile(words[words.length - 1]).click();
    // La dernière de la réserve : on revient à la première encore libre.
    expect(document.activeElement).toBe(tile(words[1]));
    const line = (): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .phrase-ordre .mot')];
    line()[0].click();
    // Rendue : le focus suit l'étiquette dans la réserve.
    expect(document.activeElement).toBe(tile(words[0]));
    // Tout posé : le focus va à la dernière étiquette posée.
    for (const w of words.slice(0, -1)) tile(w).click();
    expect(tiles()).toHaveLength(0);
    expect(document.activeElement).toBe(line()[line().length - 1]);
  });

  it('juste : la ligne en vert, la phrase dite, puis la suite vient seule', async () => {
    const c = build();
    await open([c, recognize(HELLO)]);
    for (const w of buildTarget(c)) tile(w).click();
    voice.calls = [];
    button(T.cards.validate).click();
    expect(root.querySelector('[data-carte] .phrase-ordre')!.classList.contains('etat-juste')).toBe(true);
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    expect(voice.spoken()).toEqual([c.sentence!.en]);
    expect(findButton(T.cards.validate)).toBeUndefined();
    expect(findButton(T.cards.skip)).toBeUndefined();
    for (const t of root.querySelectorAll<HTMLButtonElement>('[data-carte] .mot')) expect(t.disabled).toBe(true);
    await tick(AUTO_NEXT_MIN);
    expect(shownType()).toBe('recognize');
  });

  it('sans compter les majuscules : une étiquette en minuscule au début est juste', async () => {
    const c = build();
    const target = buildTarget(c);
    const first = target[0];
    const lower: Card = { ...c, choices: c.choices.map((w) => (w === first ? first.toLowerCase() : w)) };
    expect(first).not.toBe(first.toLowerCase());
    expect(isBuildRight(lower, [first.toLowerCase(), ...target.slice(1)])).toBe(true);
    await open([lower, recognize(HELLO)]);
    tile(first.toLowerCase()).click();
    for (const w of target.slice(1)) tile(w).click();
    button(T.cards.validate).click();
    expect(band()!.classList.contains('etat-juste')).toBe(true);
  });

  it('pas tout à fait : la bonne phrase dans le bandeau ambre, dite, « Suivant »', async () => {
    const c = build();
    await open([c, recognize(HELLO)]);
    const extra = c.choices.find((w) => !buildTarget(c).includes(w))!;
    tile(extra).click();
    voice.calls = [];
    button(T.cards.validate).click();
    expect(root.querySelector('[data-carte] .phrase-ordre')!.classList.contains('etat-faux')).toBe(true);
    expect(band()!.classList.contains('etat-faux')).toBe(true);
    expect(band()!.querySelector('.reponse-en')!.textContent).toBe(c.sentence!.en);
    expect(band()!.textContent).toContain(fr(c.sentence!.fr));
    expect(voice.spoken()).toEqual([c.sentence!.en]);
    await tick(10_000);
    expect(shownType()).toBe('build');
    button(T.cards.next).click();
    await tick(0);
    expect(shownType()).toBe('recognize');
  });

  it('un double appui sur « Valider » ne compte qu’une fois', async () => {
    const c = build();
    await open([c]);
    tile(buildTarget(c)[0]).click();
    const validate = button(T.cards.validate);
    validate.click();
    validate.click();
    expect(root.querySelectorAll('[data-carte] .bandeau')).toHaveLength(1);
  });

  it('mêmes étiquettes que « Remets dans l’ordre »', () => {
    const order = readFileSync(join(__dirname, '../../src/ui/cards/order.ts'), 'utf8');
    const buildSource = readFileSync(join(__dirname, '../../src/ui/cards/build.ts'), 'utf8');
    for (const source of [order, buildSource]) {
      expect(source).toMatch(/wordTiles\(/);
      expect(source).not.toMatch(/phrase-ordre/);
    }
  });
});

describe('répondre', () => {
  it('la réplique de l’autre en bulle à gauche, dite, traduite ; trois réponses anglaises ; « Valider » éteint', async () => {
    const c = reply();
    await open([c, recognize(HELLO)]);
    expect(shownType()).toBe('reply');
    expect(body().querySelector('.surtitre')!.textContent).toBe(T.cards.titles.reply);
    expect(bubbles()).toHaveLength(1);
    const other = bubbles()[0];
    expect(other.classList.contains('bulle-autre')).toBe(true);
    expect(other.querySelector('.bulle-en')!.textContent).toBe(c.sentence!.en);
    expect(other.querySelector('.bulle-en')!.getAttribute('lang')).toBe('en');
    expect(other.querySelector('.bulle-fr')!.textContent).toBe(fr(c.sentence!.fr));
    expect(voice.spoken()).toEqual([c.sentence!.en]);
    voice.calls = [];
    other.querySelector<HTMLButtonElement>('.bulle-ecoute')!.click();
    expect(voice.spoken()).toEqual([c.sentence!.en]);
    expect(choices().map((b) => b.textContent)).toEqual(c.choices);
    for (const b of choices()) expect(b.getAttribute('lang')).toBe('en');
    expect(button(T.cards.validate).disabled).toBe(true);
    expect(findButton(T.cards.skip)).toBeDefined();
  });

  it('un appui choisit la réponse et la dit ; juste : sa bulle à droite avec la traduction, puis la suite', async () => {
    const c = reply();
    await open([c, recognize(HELLO)]);
    voice.calls = [];
    choice(replyRight(c)).click();
    expect(choice(replyRight(c)).getAttribute('aria-pressed')).toBe('true');
    expect(voice.spoken()).toEqual([replyRight(c)]);
    button(T.cards.validate).click();
    expect(choice(replyRight(c)).classList.contains('etat-juste')).toBe(true);
    const mine = root.querySelector<HTMLElement>('[data-carte] .bulle-moi')!;
    expect(mine.querySelector('.bulle-en')!.textContent).toBe(replyRight(c));
    expect(mine.querySelector('.bulle-fr')!.textContent).toBe(fr(c.item.fr));
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    expect(findButton(T.cards.next)).toBeUndefined();
    await tick(AUTO_NEXT_MIN);
    expect(shownType()).toBe('recognize');
  });

  it('juste : la suite attend la fin de la réponse dite', async () => {
    const c = reply();
    const ends = voiceWithEnds();
    await open([c, recognize(HELLO)]);
    ends[0]();
    choice(replyRight(c)).click();
    expect(voice.spoken()).toEqual([c.sentence!.en, replyRight(c)]);
    button(T.cards.validate).click();
    await tick(AUTO_NEXT_MIN);
    expect(shownType()).toBe('reply');
    ends[1]();
    await tick(0);
    expect(shownType()).toBe('recognize');
  });

  it('pas tout à fait : la bonne réponse et sa traduction en ambre, « Suivant », pas de nouvel essai', async () => {
    const c = reply();
    await open([c, recognize(HELLO)]);
    const wrong = c.choices.find((x) => x !== replyRight(c))!;
    choice(wrong).click();
    voice.calls = [];
    button(T.cards.validate).click();
    expect(choice(wrong).classList.contains('etat-faux')).toBe(true);
    for (const b of choices()) expect(b.disabled).toBe(true);
    expect(band()!.classList.contains('etat-faux')).toBe(true);
    expect(band()!.textContent).toContain(replyRight(c));
    expect(band()!.textContent).toContain(fr(c.item.fr));
    expect(voice.spoken()).toEqual([replyRight(c)]);
    await tick(10_000);
    expect(shownType()).toBe('reply');
    button(T.cards.next).click();
    await tick(0);
    expect(shownType()).toBe('recognize');
  });

  it('un double appui sur « Valider » ne compte qu’une fois', async () => {
    const c = reply();
    await open([c]);
    choice(replyRight(c)).click();
    const validate = button(T.cards.validate);
    validate.click();
    validate.click();
    expect(root.querySelectorAll('[data-carte] .bandeau')).toHaveLength(1);
    expect(root.querySelectorAll('[data-carte] .bulle-moi')).toHaveLength(1);
  });
});

describe('présentations « Nouveau jeu »', () => {
  it('comprendre, fabriquer et répondre en ont une, pas la scène', () => {
    for (const t of ['hear', 'build', 'reply']) expect(INTRO_TYPES).toContain(t);
    expect(INTRO_TYPES).not.toContain('scene');
    expect(T.intro.games.hear.name).toBeTruthy();
    expect(T.intro.games.build.name).toBeTruthy();
    expect(T.intro.games.reply.name).toBeTruthy();
  });

  it.each([
    ['hear', hear],
    ['build', build],
    ['reply', reply],
  ] as const)('%s : la présentation d’abord, puis la carte', async (type, make) => {
    await open([make()], learned(SEEN.filter((t) => t !== type)));
    const intro = root.querySelector<HTMLElement>('[data-intro]')!;
    expect(intro.dataset.intro).toBe(type);
    expect(intro.textContent).toContain(T.intro.games[type].name);
    expect(intro.querySelector('.intro-dessin svg')).not.toBeNull();
    button(T.intro.ok).click();
    await tick(0);
    expect(shownType()).toBe(type);
    expect((await loadProgress(store)).seenIntros).toContain(type);
  });
});

describe('séances entières', () => {
  /** Leçon 1 faite, leçon 2 commencée : la scène, comprendre, fabriquer et répondre sont possibles. */
  function midProgram(): Progress {
    const p = emptyProgress();
    p.settings.speakCards = false;
    const [l1, l2] = allLessons();
    for (const it of l1.items) p.items[it.id] = { ...dueState(2), due: '2026-12-05' };
    p.items[l2.items[0].id] = dueState(1);
    p.lessonsDone = [l1.id];
    p.scenesHeard = [sceneOf(l1.id)!.id];
    // Au plus deux « Nouveau jeu » par séance : comprendre et les jeux déjà présentés, fabriquer et répondre le
    // seront dans cette séance.
    p.seenIntros = ['truefalse', 'gap', 'spell', 'memory', 'match', 'hear'];
    return p;
  }

  const FOUR: CardType[] = ['scene', 'hear', 'build', 'reply'];

  /** Une graine dont la séance du jour contient les quatre cartes. */
  function dailyWithAll(p: Progress): SessionPlan {
    for (let seed = 1; seed < 60; seed++) {
      const daily = planDaily(p, TODAY, seeded(seed));
      if (FOUR.every((t) => daily.cards.some((c) => c.type === t))) return daily;
    }
    throw new Error('aucune séance avec les quatre cartes');
  }

  it('la séance du jour se joue au bout : chacune des quatre cartes est vraiment affichée', async () => {
    voice.listening = false;
    const p = midProgram();
    await saveProgress(store, p);
    const app = await startApp(root, { voice, store, rng: seeded(1), now });
    const daily = dailyWithAll(app.progress);
    app.go({ name: 'session', plan: daily });
    await flush();
    const seen: string[] = [];
    await playSessionToEnd(root, { seen });
    expect(onDone()).toBe(true);
    for (const t of FOUR) expect(seen).toContain(t);
    const saved = await loadProgress(store);
    expect(saved.scenesHeard).toContain(sceneOf(allLessons()[1].id)!.id);
    expect([...saved.seenIntros].sort()).toEqual(['build', 'gap', 'hear', 'match', 'memory', 'reply', 'spell', 'truefalse']);
    expect(saved.lastDailyDone).toBe(TODAY);
    // Les éléments fabriqués ne reçoivent jamais de niveau.
    expect(Object.keys(saved.items).some((id) => id.includes('#'))).toBe(false);
  });

  it('avec des réponses fausses à comprendre, fabriquer et répondre : la séance va au bout, les cartes reviennent', async () => {
    voice.listening = false;
    const p = midProgram();
    await saveProgress(store, p);
    const app = await startApp(root, { voice, store, rng: seeded(1), now });
    const daily = dailyWithAll(app.progress);
    app.go({ name: 'session', plan: daily });
    await flush();
    const seen: string[] = [];
    const missed = new Set<string>();
    await playSessionToEnd(root, {
      seen,
      wrong: (type, element) => {
        if (!['hear', 'build', 'reply'].includes(type) || missed.has(element)) return false;
        missed.add(element);
        return true;
      },
    });
    expect(onDone()).toBe(true);
    expect(missed.size).toBeGreaterThanOrEqual(3);
    // Fabriquer ratée revient toujours ; comprendre et répondre (« choisir ») reviennent tant que la part de
    // « choisir » de la séance jouée reste sous 55 % (ou sous celle du plan).
    expect(seen.filter((s) => s === 'build').length).toBeGreaterThanOrEqual(2);
    const planned = daily.cards.filter((c) => ['hear', 'build', 'reply'].includes(c.type)).length;
    expect(seen.filter((s) => ['hear', 'build', 'reply'].includes(s)).length).toBeGreaterThan(planned);
    const saved = await loadProgress(store);
    expect(saved.skills.ecoute).toContain('0');
    expect(saved.skills.ecriture).toContain('0');
  });

  it('une leçon entière se joue au bout, sa scène comprise', async () => {
    voice.listening = false;
    const p = emptyProgress();
    p.settings.speakCards = false;
    await saveProgress(store, p);
    const app = await startApp(root, { voice, store, rng: seeded(1), now });
    const lesson = planLesson(app.progress, allLessons()[0].id, seeded(3));
    expect(lesson.cards[0].type).toBe('scene');
    app.go({ name: 'session', plan: lesson });
    await flush();
    const seen: string[] = [];
    await playSessionToEnd(root, { seen });
    expect(onDone()).toBe(true);
    expect(seen[0]).toBe('scene');
    const saved = await loadProgress(store);
    expect(saved.scenesHeard).toContain(sceneOf(allLessons()[0].id)!.id);
    expect(saved.lessonsDone).toContain(allLessons()[0].id);
  });

  it('sans voix anglaise : pas de carte comprendre, la scène et répondre se jouent quand même', async () => {
    voice.listening = false;
    voice.englishVoice = false;
    const app = await startSettled(midProgram());
    expect(app.hasVoice).toBe(false);
    const daily = dailyWithAll(app.progress);
    const converted = withoutListen(daily, seeded(1));
    expect(converted.cards.some((c) => c.type === 'hear')).toBe(false);
    app.go({ name: 'session', plan: daily });
    await flush();
    const seen: string[] = [];
    await playSessionToEnd(root, { seen });
    expect(onDone()).toBe(true);
    expect(seen).not.toContain('hear');
    for (const t of ['scene', 'build', 'reply']) expect(seen).toContain(t);
  });
});

describe('tenue à l’écran', () => {
  const css = readFileSync(join(__dirname, '../../src/ui/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('aucune couleur en dur dans les nouvelles règles', () => {
    const rules = [...css.matchAll(/\.(scene-[a-z-]+|phrase-entendue)[^{]*\{[^}]*\}/g)].map((m) => m[0]);
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(r).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgb\(|hsl\(/);
  });

  it('les bulles de la carte gardent 85 % de largeur au plus', () => {
    expect(css).toMatch(/\.bulle\s*\{[^}]*max-width:\s*85%/);
  });

  it('les textes ont leur espace insécable devant ? et !', () => {
    for (const t of [T.cards.titles.hear, T.cards.titles.reply]) expect(t).toMatch(/ \?$/);
  });

  it('les nouvelles cartes sont dans la séance (aucune n’est passée sans écran)', async () => {
    const session = readFileSync(join(__dirname, '../../src/ui/screens/session.ts'), 'utf8');
    for (const t of ['scene', 'hear', 'build', 'reply']) expect(session).toMatch(new RegExp(`\\b${t}: ${t}\\.render`));
  });
});

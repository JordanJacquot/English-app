import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { planDaily, type Card, type CardType, type SessionPlan } from '../../src/core/session';
import type { ItemState } from '../../src/core/srs';
import { allLessons, findItem, tokens } from '../../src/content';
import type { Item } from '../../src/content/types';
import { canSpell, gapAnswer, gapCard, spellCard, spellTarget, trueFalseCard } from '../../src/core/exercises';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { seeded } from '../helpers/rng';
import { flush, playSessionToEnd } from '../helpers/play';
import { fr } from '../../src/ui/dom';
import { setAutoNextDelays } from '../../src/ui/screens/session';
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
  // Après une bonne réponse, la suite vient seule : sans attente ici (les délais sont vérifiés dans
  // auto-next.test.ts).
  setAutoNextDelays(0, 0);
});

afterEach(() => {
  vi.restoreAllMocks();
  setAutoNextDelays();
});

function item(id: string): Item {
  const found = findItem(id);
  if (!found) throw new Error(`élément inconnu : ${id}`);
  return found;
}

const HELLO = item('t1-l1-hello');
const GOODBYE = item('t1-l1-goodbye');
const GOOD_NIGHT = item('t1-l1-good-night');
const I_AM_FINE = item('t1-l1-i-am-fine');
const HOW = item('t1-l1-how-are-you');

const ALL_SEEN = ['truefalse', 'gap', 'spell'];

/** Vrai ou faux : la bonne traduction (vrai) ou celle d'un autre mot (faux). */
const trueCard = (it: Item): Card => ({ type: 'truefalse', item: it, choices: [it.fr] });
const falseCard = (it: Item, shown: string): Card => ({ type: 'truefalse', item: it, choices: [shown] });
const gap = (it: Item): Card => gapCard(it, seeded(1))!;
const spell = (it: Item): Card => spellCard(it, seeded(1));

const dueState = (level: ItemState['level']): ItemState => ({ level, due: TODAY, known: false, misses: 0, last: null });

/** Une progression où les éléments sont à revoir, au niveau donné ; les présentations déjà vues par défaut. */
function learned(items: Item[], level: ItemState['level'] = 2, seenIntros: string[] = ALL_SEEN): Progress {
  const p = emptyProgress();
  for (const it of items) p.items[it.id] = dueState(level);
  p.seenIntros = [...seenIntros];
  return p;
}

function plan(cards: Card[]): SessionPlan {
  return { kind: 'daily', scored: true, lessonId: null, cards };
}

async function start(p?: Progress): Promise<App> {
  if (p) await saveProgress(store, p);
  return startApp(root, { voice, store, rng: seeded(1), now });
}

async function open(cards: Card[], p?: Progress): Promise<App> {
  const app = await start(p);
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

function body(): HTMLElement {
  const b = root.querySelector<HTMLElement>('[data-carte]');
  if (!b) throw new Error('aucune carte affichée');
  return b;
}

function shownType(): string | undefined {
  return root.querySelector<HTMLElement>('[data-carte]')?.dataset.carte;
}

function choices(): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .choix')];
}

function choice(text: string): HTMLButtonElement {
  const b = choices().find((x) => (x.textContent ?? '').trim() === text);
  if (!b) throw new Error(`pas de choix « ${text} » : ${choices().map((x) => x.textContent).join(' | ')}`);
  return b;
}

const onDone = (): boolean => root.querySelector('.ecran.fin') !== null;
const onHome = (): boolean => root.querySelector('.ecran.accueil') !== null;
const band = (): HTMLElement | null => root.querySelector<HTMLElement>('[data-carte] .bandeau');

/** Les cases du mot à épeler : la lettre posée, '' si vide ; espaces et apostrophes à part. */
function slots(): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .cases .case')];
}
function slotLetters(): string[] {
  return slots().map((s) => (s.textContent ?? '').trim().toLowerCase());
}
function tiles(): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .lettres .lettre')];
}
/** Une tuile encore disponible portant cette lettre. */
function tile(letter: string): HTMLButtonElement {
  const t = tiles().find((x) => !x.disabled && (x.textContent ?? '').trim().toLowerCase() === letter);
  if (!t) throw new Error(`pas de tuile « ${letter} »`);
  return t;
}

function spellWord(letters: string[]): void {
  for (const l of letters) tile(l).click();
}

describe('vrai ou faux', () => {
  it('le mot anglais en grand, dit à l’arrivée, « veut dire » et le français montré, deux gros boutons', async () => {
    await open([falseCard(HELLO, GOODBYE.fr)], learned([HELLO]));
    expect(shownType()).toBe('truefalse');
    expect(body().querySelector('.surtitre')!.textContent).toBe(T.cards.titles.truefalse);
    expect(body().querySelector('.vedette')!.textContent).toBe('Hello');
    expect(body().textContent).toContain(T.cards.means);
    expect(body().querySelector('.affirmation')!.textContent).toBe(fr(GOODBYE.fr));
    expect(voice.spoken()).toEqual(['Hello']);
    expect(findButton(T.cards.listen)).toBeDefined();
    expect(choices().map((b) => b.textContent)).toEqual([T.cards.saysTrue, T.cards.saysFalse]);
    expect(body().querySelector('.vrai-faux')).not.toBeNull();
  });

  it('vrai sur une bonne traduction : juste, la bonne traduction rappelée, le niveau monte', async () => {
    await open([trueCard(HELLO)], learned([HELLO]));
    choice(T.cards.saysTrue).click();
    expect(choice(T.cards.saysTrue).classList.contains('etat-juste')).toBe(true);
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    expect(band()!.querySelector('.rappel')!.textContent).toBe(`Hello ${T.cards.means} ${fr(HELLO.fr)}`);
    expect(choices().every((b) => b.disabled)).toBe(true);
    // Juste : pas de « Suivant », la séance passe seule à la suite.
    expect(findButton(T.cards.next)).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[HELLO.id].level).toBe(3);
  });

  it('faux sur une mauvaise traduction : juste aussi', async () => {
    await open([falseCard(HELLO, GOODBYE.fr)], learned([HELLO]));
    choice(T.cards.saysFalse).click();
    expect(choice(T.cards.saysFalse).classList.contains('etat-juste')).toBe(true);
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    expect(band()!.textContent).toContain(`Hello ${T.cards.means} ${fr(HELLO.fr)}`);
  });

  it('vrai sur une mauvaise traduction : pas tout à fait, sans rouge, la bonne traduction rappelée et dite', async () => {
    // Une découverte ensuite : la carte ratée revient après elle (jamais collée à elle-même).
    await open([falseCard(HELLO, GOODBYE.fr), { type: 'discover', item: GOOD_NIGHT, choices: [] }], learned([HELLO]));
    voice.calls = [];
    choice(T.cards.saysTrue).click();
    expect(choice(T.cards.saysTrue).classList.contains('etat-faux')).toBe(true);
    expect(choice(T.cards.saysFalse).classList.contains('etat-juste')).toBe(true);
    expect(band()!.classList.contains('etat-faux')).toBe(true);
    expect(band()!.textContent).toContain(T.session.wrong);
    expect(band()!.textContent).toContain(`Hello ${T.cards.means} ${fr(HELLO.fr)}`);
    expect(voice.spoken()).toEqual(['Hello']);
    expect(document.activeElement).toBe(button(T.cards.next));
    button(T.cards.next).click();
    await flush();
    expect(shownType()).toBe('discover');
    button(T.cards.next).click();
    await flush();
    // Ratée : elle revient une fois, et le niveau repart du début.
    expect(shownType()).toBe('truefalse');
    choice(T.cards.saysFalse).click();
    expect(findButton(T.cards.next)).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[HELLO.id].level).toBe(1);
  });

  it('une carte tirée par la logique se joue : la réponse juste est toujours reconnue', async () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      document.body.innerHTML = '<div id="app"></div>';
      root = document.getElementById('app')!;
      store = memoryStore();
      const c = trueFalseCard(HELLO, seeded(seed));
      await open([c], learned([HELLO]));
      const isTrue = c.choices[0] === HELLO.fr;
      choice(isTrue ? T.cards.saysTrue : T.cards.saysFalse).click();
      expect(band()!.classList.contains('etat-juste'), `graine ${seed}`).toBe(true);
    }
  });
});

describe('mot manquant', () => {
  it('la phrase avec un trou visible, la traduction de toute la phrase dessous, trois mots', async () => {
    const c = gap(I_AM_FINE);
    const answer = gapAnswer(c);
    await open([c], learned([I_AM_FINE], 3));
    expect(shownType()).toBe('gap');
    expect(body().querySelector('.surtitre')!.textContent).toBe(T.cards.titles.gap);
    const phrase = body().querySelector<HTMLElement>('.phrase-trou')!;
    expect(phrase.querySelector('.trou')).not.toBeNull();
    // L'étiquette du trou est en français, dans une phrase anglaise.
    expect(phrase.querySelector('.trou')!.getAttribute('lang')).toBe('fr');
    expect(phrase.textContent).not.toContain('_');
    const words = tokens(I_AM_FINE).map((t, i) => (i === c.gapIndex ? t.replace(answer, '') : t));
    expect(phrase.textContent!.replace(/\s+/g, ' ').trim()).toBe(words.join(' ').replace(/\s+/g, ' ').trim());
    // La traduction vient juste après la phrase.
    expect(phrase.nextElementSibling!.textContent).toBe(fr(I_AM_FINE.fr));
    expect(choices().map((b) => b.textContent).sort()).toEqual([...c.choices].sort());
    // La phrase n'est pas dite avant la réponse : elle donnerait le mot.
    expect(voice.spoken()).toEqual([]);
  });

  it('le bon mot : juste, la phrase complète affichée et dite, le niveau monte', async () => {
    const c = gap(I_AM_FINE);
    await open([c], learned([I_AM_FINE], 3));
    choice(gapAnswer(c)).click();
    expect(choice(gapAnswer(c)).classList.contains('etat-juste')).toBe(true);
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    const phrase = body().querySelector<HTMLElement>('.phrase-trou')!;
    expect(phrase.querySelector('.trou')).toBeNull();
    expect(phrase.textContent!.replace(/\s+/g, ' ').trim()).toBe(I_AM_FINE.en);
    expect(voice.spoken()).toEqual([I_AM_FINE.en]);
    expect(findButton(T.cards.next)).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[I_AM_FINE.id].level).toBe(4);
  });

  it('un autre mot : pas tout à fait, la phrase complète affichée et dite', async () => {
    const c = gap(I_AM_FINE);
    const wrong = c.choices.find((w) => w.toLowerCase() !== gapAnswer(c).toLowerCase())!;
    await open([c], learned([I_AM_FINE], 3));
    choice(wrong).click();
    expect(choice(wrong).classList.contains('etat-faux')).toBe(true);
    expect(choice(gapAnswer(c)).classList.contains('etat-juste')).toBe(true);
    expect(band()!.classList.contains('etat-faux')).toBe(true);
    expect(band()!.textContent).toContain(I_AM_FINE.en);
    const phrase = body().querySelector<HTMLElement>('.phrase-trou')!;
    expect(phrase.textContent!.replace(/\s+/g, ' ').trim()).toBe(I_AM_FINE.en);
    expect(voice.spoken()).toContain(I_AM_FINE.en);
  });

  it('pour chaque phrase du programme qui a une carte : le bon mot est juste, la phrase se reforme', async () => {
    const phrases = allLessons()
      .flatMap((l) => l.items)
      .filter((i) => i.kind === 'phrase');
    let played = 0;
    for (const p of phrases) {
      const c = gapCard(p, seeded(2));
      if (!c) continue;
      document.body.innerHTML = '<div id="app"></div>';
      root = document.getElementById('app')!;
      store = memoryStore();
      await open([c], learned([p], 3));
      const right = choices().filter((b) => b.textContent!.toLowerCase() === gapAnswer(c).toLowerCase());
      expect(right, p.id).toHaveLength(1);
      right[0].click();
      expect(band()!.classList.contains('etat-juste'), p.id).toBe(true);
      expect(body().querySelector('.phrase-trou')!.textContent!.replace(/\s+/g, ' ').trim(), p.id).toBe(p.en);
      played++;
    }
    expect(played).toBeGreaterThan(20);
  }, 60_000);
});

describe('épeler', () => {
  it('le français, le mot dit à l’arrivée et pour réécouter, jamais écrit avant la réponse', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4));
    expect(shownType()).toBe('spell');
    expect(body().querySelector('.surtitre')!.textContent).toBe(T.cards.titles.spell);
    expect(body().textContent).toContain(fr(GOOD_NIGHT.fr));
    expect(body().textContent!.toLowerCase()).not.toContain('good');
    expect(body().textContent!.toLowerCase()).not.toContain('night');
    expect(voice.calls).toContainEqual({ method: 'speak', text: GOOD_NIGHT.en, slow: false });
    voice.calls = [];
    button(T.cards.listen).click();
    button(T.cards.slow).click();
    expect(voice.calls).toEqual([
      { method: 'speak', text: GOOD_NIGHT.en, slow: false },
      { method: 'speak', text: GOOD_NIGHT.en, slow: true },
    ]);
  });

  it('une case par lettre, l’espace déjà en place ; les tuiles : les lettres et deux de plus, en capitales', async () => {
    const c = spell(GOOD_NIGHT);
    await open([c], learned([GOOD_NIGHT], 4));
    expect(slots()).toHaveLength(spellTarget(GOOD_NIGHT).length);
    const row = root.querySelector('[data-carte] .cases')!;
    const kinds = [...row.children].map((e) => (e.classList.contains('case') ? 'l' : e.classList.contains('case-espace') ? ' ' : '?'));
    expect(kinds.join('')).toBe('llll lllll');
    expect(tiles()).toHaveLength(c.choices.length);
    expect(tiles().map((t) => t.textContent).sort()).toEqual(c.choices.map((l) => l.toUpperCase()).sort());
    expect(button(T.cards.validate).disabled).toBe(true);
  });

  it('une apostrophe est déjà placée, à part', async () => {
    const word: Item = { id: 't-dont', en: "don't", fr: 'ne pas', say: 'dône', kind: 'word' };
    expect(canSpell(word)).toBe(true);
    await open([spell(word)], learned([HELLO], 4));
    const row = root.querySelector('[data-carte] .cases')!;
    const kinds = [...row.children].map((e) =>
      e.classList.contains('case') ? 'l' : e.classList.contains('case-apostrophe') ? "'" : '?',
    );
    expect(kinds.join('')).toBe("lll'l");
    expect(row.querySelector('.case-apostrophe')!.textContent).toBe("'");
  });

  it('un appui pose la lettre dans la première case libre, un appui sur la case la rend', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4));
    const before = tiles().filter((t) => !t.disabled).length;
    tile('g').click();
    tile('o').click();
    expect(slotLetters().slice(0, 3)).toEqual(['g', 'o', '']);
    expect(tiles().filter((t) => !t.disabled).length).toBe(before - 2);
    // La première case rendue : la lettre revient dans les tuiles, la case est de nouveau libre.
    slots()[0].click();
    expect(slotLetters().slice(0, 3)).toEqual(['', 'o', '']);
    expect(tiles().filter((t) => !t.disabled).length).toBe(before - 1);
    // La lettre suivante va dans la première case libre.
    tile('n').click();
    expect(slotLetters().slice(0, 2)).toEqual(['n', 'o']);
  });

  it('« Valider » quand toutes les cases sont remplies ; bien écrit : juste, le niveau monte', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4));
    const target = spellTarget(GOOD_NIGHT);
    spellWord(target.slice(0, -1));
    expect(button(T.cards.validate).disabled).toBe(true);
    spellWord(target.slice(-1));
    expect(button(T.cards.validate).disabled).toBe(false);
    button(T.cards.validate).click();
    expect(root.querySelector('[data-carte] .cases.etat-juste')).not.toBeNull();
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    expect(findButton(T.cards.validate)).toBeUndefined();
    expect(slots().every((s) => s.disabled)).toBe(true);
    expect(tiles().every((t) => t.disabled)).toBe(true);
    expect(findButton(T.cards.next)).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[GOOD_NIGHT.id].level).toBe(5);
  });

  it('mal écrit : le bandeau montre la bonne orthographe, en ambre, jamais en rouge', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4));
    const target = spellTarget(GOOD_NIGHT);
    const swapped = [target[1], target[0], ...target.slice(2)];
    spellWord(swapped);
    button(T.cards.validate).click();
    expect(root.querySelector('[data-carte] .cases.etat-faux')).not.toBeNull();
    expect(band()!.classList.contains('etat-faux')).toBe(true);
    expect(band()!.querySelector('.reponse-en')!.textContent).toBe(GOOD_NIGHT.en);
    expect(voice.spoken()).toContain(GOOD_NIGHT.en);
  });

  it('la page ne porte jamais le mot attendu : la carte est repérée par son rang dans la séance', async () => {
    await open([trueCard(HELLO), spell(GOOD_NIGHT)], learned([HELLO, GOOD_NIGHT], 4));
    expect(body().dataset.element).toBe(HELLO.id);
    choice(T.cards.saysTrue).click();
    await flush();
    expect(shownType()).toBe('spell');
    expect(body().dataset.element).toBe('2');
    expect(body().outerHTML.toLowerCase()).not.toContain('good');
    expect(body().outerHTML.toLowerCase()).not.toContain('night');
  });

  it('une case remplie dit sa lettre et qu’un appui la rend', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4));
    tile('g').click();
    expect(slots()[0].getAttribute('aria-label')).toBe(T.cards.spellFilled('g'));
    expect(T.cards.spellFilled('g')).toContain('G');
    expect(slots()[1].getAttribute('aria-label')).toBe(T.cards.spellEmpty);
    slots()[0].click();
    expect(slots()[0].getAttribute('aria-label')).toBe(T.cards.spellEmpty);
  });

  it('après une lettre posée, le focus va à la tuile suivante, puis à « Valider » ; une lettre rendue garde le focus sur sa tuile', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4));
    const target = spellTarget(GOOD_NIGHT);
    const first = tile(target[0]);
    first.click();
    const active = document.activeElement as HTMLButtonElement;
    expect(tiles()).toContain(active);
    expect(active.disabled).toBe(false);
    // La tuile suivante dans l'ordre (en revenant au début au besoin), encore libre.
    const free = tiles().filter((t) => !t.disabled);
    const after = tiles().slice(tiles().indexOf(first) + 1).find((t) => !t.disabled) ?? free[0];
    expect(active).toBe(after);
    slots()[0].click();
    expect(document.activeElement).toBe(first);
    spellWord(target);
    expect(document.activeElement).toBe(button(T.cards.validate));
  });
});

describe('« Passer »', () => {
  it.each([
    ['truefalse', () => trueCard(HELLO), HELLO, 2],
    ['gap', () => gap(I_AM_FINE), I_AM_FINE, 3],
    ['spell', () => spell(GOOD_NIGHT), GOOD_NIGHT, 4],
  ] as const)('%s : un lien discret ; passer n’enregistre rien, la carte ne revient pas', async (type, make, it, level) => {
    const base = learned([it, GOODBYE], level);
    base.items[GOODBYE.id] = dueState(2);
    await open([make(), trueCard(GOODBYE)], base);
    expect(shownType()).toBe(type);
    const skip = button(T.cards.skip);
    expect(skip.classList.contains('lien')).toBe(true);
    skip.click();
    skip.click();
    await flush();
    expect(shownType()).toBe('truefalse');
    expect(body().dataset.element).toBe(GOODBYE.id);
    choice(T.cards.saysTrue).click();
    await flush();
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    expect(saved.items[it.id]).toEqual(dueState(level));
    expect(saved.items[GOODBYE.id].level).toBe(3);
  });

  it('après la réponse, « Passer » n’est plus proposé', async () => {
    await open([trueCard(HELLO)], learned([HELLO]));
    choice(T.cards.saysTrue).click();
    expect(findButton(T.cards.skip)).toBeUndefined();
  });

  it('passer la dernière carte mène à la fin de la séance', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4));
    button(T.cards.skip).click();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[GOOD_NIGHT.id]).toEqual(dueState(4));
  });
});

describe('double appui', () => {
  it('vrai ou faux : deux appuis rapides, seul le premier compte', async () => {
    await open([trueCard(HELLO)], learned([HELLO]));
    choice(T.cards.saysTrue).click();
    choice(T.cards.saysFalse).click();
    expect(root.querySelector('[data-carte] .etat-faux')).toBeNull();
    // La suite vient une seule fois (un appui sur la carte pendant l'attente : voir auto-next.test.ts).
    expect(findButton(T.cards.next)).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[HELLO.id].level).toBe(3);
  });

  it('mot manquant : deux appuis rapides, seul le premier compte', async () => {
    const c = gap(I_AM_FINE);
    const wrong = c.choices.find((w) => w !== gapAnswer(c))!;
    await open([c], learned([I_AM_FINE], 3));
    choice(gapAnswer(c)).click();
    choice(wrong).click();
    expect(root.querySelector('[data-carte] .etat-faux')).toBeNull();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[I_AM_FINE.id].level).toBe(4);
  });

  it('épeler : « Valider » deux fois ne compte qu’une fois', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4));
    spellWord(spellTarget(GOOD_NIGHT));
    const validate = button(T.cards.validate);
    validate.click();
    validate.click();
    expect(root.querySelectorAll('[data-carte] .bandeau')).toHaveLength(1);
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[GOOD_NIGHT.id].level).toBe(5);
  });
});

describe('« Nouveau jeu »', () => {
  const intro = (): HTMLElement | null => root.querySelector<HTMLElement>('[data-intro]');

  it('avant le premier vrai ou faux : la présentation, à la place de la carte, sans compter', async () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await open([trueCard(HELLO)], learned([HELLO], 2, []));
    expect(root.querySelector('[data-carte]')).toBeNull();
    const shown = intro()!;
    expect(shown.dataset.intro).toBe('truefalse');
    expect(shown.querySelector('.surtitre')!.textContent).toBe(T.intro.title);
    expect(shown.textContent).toContain(T.intro.games.truefalse.name);
    expect(shown.textContent).toContain(T.intro.games.truefalse.text);
    expect(shown.querySelector('svg')).not.toBeNull();
    expect(voice.spoken()).toEqual([]);
    expect(parseFloat(root.querySelector<HTMLElement>('.barre > div')!.style.width)).toBe(0);
    expect(scroll).toHaveBeenCalledWith(0, 0);
    const ok = button(T.intro.ok);
    expect(document.activeElement).toBe(ok);
    for (const call of focus.mock.calls) expect(call[0]).toEqual({ preventScroll: true });

    scroll.mockClear();
    ok.click();
    await flush();
    expect(intro()).toBeNull();
    expect(shownType()).toBe('truefalse');
    expect(scroll).toHaveBeenCalledWith(0, 0);
    expect(voice.spoken()).toEqual(['Hello']);
    // Enregistrée tout de suite, avant la fin de la séance.
    expect((await loadProgress(store)).seenIntros).toEqual(['truefalse']);
  });

  it('montrée une seule fois : ni pour la carte suivante du même type, ni à la séance suivante', async () => {
    const app = await open([trueCard(HELLO), trueCard(GOODBYE)], learned([HELLO, GOODBYE], 2, []));
    button(T.intro.ok).click();
    await flush();
    choice(T.cards.saysTrue).click();
    await flush();
    expect(intro()).toBeNull();
    expect(shownType()).toBe('truefalse');
    choice(T.cards.saysTrue).click();
    await flush();
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    expect(saved.seenIntros).toEqual(['truefalse']);
    expect(saved.items[HELLO.id].level).toBe(3);

    app.go({ name: 'session', plan: plan([trueCard(HELLO)]) });
    await flush();
    expect(intro()).toBeNull();
    expect(shownType()).toBe('truefalse');
  });

  it('séance quittée juste après : la présentation ne revient pas', async () => {
    await open([trueCard(HELLO), spell(GOOD_NIGHT)], learned([HELLO, GOOD_NIGHT], 2, []));
    button(T.intro.ok).click();
    await flush();
    button(T.session.close).click();
    await flush();
    expect(onHome()).toBe(true);
    expect((await loadProgress(store)).seenIntros).toEqual(['truefalse']);

    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
    const app = await start();
    app.go({ name: 'session', plan: plan([trueCard(HELLO)]) });
    await flush();
    expect(intro()).toBeNull();
    expect(shownType()).toBe('truefalse');
  });

  it('chaque nouveau type a sa présentation, et les enregistrements suivants la gardent', async () => {
    const c = gap(I_AM_FINE);
    await open([trueCard(HELLO), c, spell(GOOD_NIGHT)], learned([HELLO, I_AM_FINE, GOOD_NIGHT], 2, []));
    for (const type of ['truefalse', 'gap', 'spell'] as const) {
      expect(intro()!.dataset.intro).toBe(type);
      expect(intro()!.textContent).toContain(T.intro.games[type].name);
      button(T.intro.ok).click();
      await flush();
      expect(shownType()).toBe(type);
      button(T.cards.skip).click();
      await flush();
    }
    expect(onDone()).toBe(true);
    expect([...(await loadProgress(store)).seenIntros].sort()).toEqual(['gap', 'spell', 'truefalse']);
  });

  it('la croix marche pendant la présentation, et rien n’est noté', async () => {
    await open([trueCard(HELLO)], learned([HELLO], 2, []));
    button(T.session.close).click();
    await flush();
    expect(onHome()).toBe(true);
    expect((await loadProgress(store)).seenIntros).toEqual([]);
  });

  it('« J’ai compris » touché deux fois : une seule carte, une seule entrée', async () => {
    await open([trueCard(HELLO), trueCard(GOODBYE)], learned([HELLO, GOODBYE], 2, []));
    const ok = button(T.intro.ok);
    ok.click();
    ok.click();
    await flush();
    expect(body().dataset.element).toBe(HELLO.id);
    expect((await loadProgress(store)).seenIntros).toEqual(['truefalse']);
  });

  it('une présentation déjà vue d’un autre type ne cache pas celle-ci', async () => {
    await open([spell(GOOD_NIGHT)], learned([GOOD_NIGHT], 4, ['truefalse']));
    expect(intro()!.dataset.intro).toBe('spell');
  });
});

describe('séance du jour avec les nouveaux exercices', () => {
  it('la séance tirée par la logique se joue au bout, présentations comprises', async () => {
    // Des révisions à plusieurs niveaux : vrai ou faux possible aux niveaux 1 et 2, mot manquant pour les phrases
    // déjà remises dans l'ordre la dernière fois, épeler aux niveaux 4 et 5 ; et une nouveauté d'une leçon pas encore
    // faite.
    const p = emptyProgress();
    p.settings.speakCards = false;
    p.items[HELLO.id] = dueState(1);
    p.items[GOODBYE.id] = dueState(2);
    p.items[I_AM_FINE.id] = { ...dueState(1), last: 'order' };
    p.items[HOW.id] = { ...dueState(1), last: 'order' };
    p.items[GOOD_NIGHT.id] = dueState(4);
    p.items[item('t1-l1-fine').id] = dueState(5);
    // Au plus deux « Nouveau jeu » par séance : les jeux et vrai ou faux sont déjà présentés, mot manquant et épeler
    // le seront dans cette séance.
    p.seenIntros = ['memory', 'match', 'truefalse'];
    voice.listening = false;
    const app = await start(p);
    let found: CardType[] = [];
    let seed = 1;
    let daily = planDaily(app.progress, TODAY, seeded(seed));
    // Une graine dont la séance contient les trois nouveaux types.
    for (; seed < 50; seed++) {
      daily = planDaily(app.progress, TODAY, seeded(seed));
      found = [...new Set(daily.cards.map((c) => c.type))];
      if (['truefalse', 'gap', 'spell'].every((t) => found.includes(t as CardType))) break;
    }
    expect(found).toEqual(expect.arrayContaining(['truefalse', 'gap', 'spell']));
    app.go({ name: 'session', plan: daily });
    await flush();
    const seen: string[] = [];
    await playSessionToEnd(root, { seen });
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    // Les deux présentations de la séance sont vues et retenues, aucune autre.
    expect([...saved.seenIntros].sort()).toEqual(['gap', 'match', 'memory', 'spell', 'truefalse']);
    // Un jeu de paires au milieu, joué.
    expect(daily.cards.some((c) => c.type === 'memory')).toBe(true);
    expect(seen).toContain('memory');
    expect(saved.lastDailyDone).toBe(TODAY);
    // La scène de la leçon est vraiment affichée et écoutée jusqu'au bout.
    const scene = daily.cards.find((c) => c.type === 'scene');
    expect(scene).toBeDefined();
    expect(seen).toContain('scene');
    expect(saved.scenesHeard).toContain(scene!.item.id);
  });
});

describe('la phrase de « Comment ça va ? »', () => {
  it('le français du contenu ne laisse jamais « ? » seul à la ligne', async () => {
    const c = gap(HOW);
    await open([c], learned([HOW], 3));
    expect(body().textContent).toContain(fr(HOW.fr));
    expect(fr(HOW.fr)).toContain(' ?');
  });
});

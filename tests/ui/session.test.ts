import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { planDaily, type Card, type CardType, type SessionPlan } from '../../src/core/session';
import type { ItemState } from '../../src/core/srs';
import { allLessons, findItem, tokens } from '../../src/content';
import type { Item } from '../../src/content/types';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { seeded } from '../helpers/rng';
import { spellCard } from '../../src/core/exercises';
import { fr } from '../../src/ui/dom';
import { AUTO_NEXT_MAX, AUTO_NEXT_MIN, setAutoNextDelays } from '../../src/ui/screens/session';
import { playSessionToEnd } from '../helpers/play';
import { T } from '../../src/ui/texts';

const TODAY = '2026-12-01';
/** L'heure du téléphone, modifiable par un test. */
let clock = new Date(2026, 11, 1, 10, 0, 0);
const now = () => clock;

let root: HTMLElement;
let voice: FakeVoice;
let store: MemoryStore;

beforeEach(() => {
  clock = new Date(2026, 11, 1, 10, 0, 0);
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
  setVisibility('visible');
  setAutoNextDelays();
});

function item(id: string): Item {
  const found = findItem(id);
  if (!found) throw new Error(`élément inconnu : ${id}`);
  return found;
}

const HELLO = item('t1-l1-hello');
const GOODBYE = item('t1-l1-goodbye');
const FINE = item('t1-l1-fine');
const HOW = item('t1-l1-how-are-you');

/** Une carte ; les choix sont la bonne réponse suivie de celles de deux autres éléments. */
function card(type: CardType, it: Item): Card {
  const others = [HELLO, GOODBYE, FINE, HOW].filter((o) => o.id !== it.id).slice(0, 2);
  let choices: string[] = [];
  if (type === 'recognize' || type === 'listen') choices = [it.fr, ...others.map((o) => o.fr)];
  if (type === 'translate') choices = [it.en, ...others.map((o) => o.en)];
  return { type, item: it, choices };
}

function plan(cards: Card[], kind: SessionPlan['kind'] = 'daily'): SessionPlan {
  return { kind, scored: kind !== 'review', lessonId: null, cards };
}

/** Un élément déjà appris, à revoir aujourd'hui. */
const dueState = (level: ItemState['level']): ItemState => ({ level, due: TODAY, known: false, misses: 0, last: null });

async function start(p?: Progress): Promise<App> {
  if (p) await saveProgress(store, p);
  return startApp(root, { voice, store, rng: seeded(1), now });
}

/** Démarre et laisse la vérification de la voix aller au bout (confirmation d'une absence comprise). */
async function startSettled(p?: Progress): Promise<App> {
  vi.useFakeTimers();
  try {
    const app = await start(p);
    await vi.advanceTimersByTimeAsync(5_000);
    return app;
  } finally {
    vi.useRealTimers();
  }
}

async function open(cards: Card[], p?: Progress, kind: SessionPlan['kind'] = 'daily'): Promise<App> {
  const app = await start(p);
  app.go({ name: 'session', plan: plan(cards, kind) });
  await flush();
  return app;
}

/** Laisse passer les promesses en attente (enregistrement, voix). */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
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

/**
 * La carte affichée : son type et son élément. Épeler ne porte que son rang dans la séance (la page ne doit pas
 * donner le mot) : son élément est alors null.
 */
function shown(): { type: CardType; item: Item | null } | null {
  const c = root.querySelector<HTMLElement>('[data-carte]');
  if (!c) return null;
  return { type: c.dataset.carte as CardType, item: findItem(c.dataset.element!) ?? null };
}

function choiceButtons(): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .choix')];
}

function choice(text: string): HTMLButtonElement {
  const b = choiceButtons().find((x) => x.textContent === text);
  if (!b) throw new Error(`pas de choix « ${text} »`);
  return b;
}

function onDone(): boolean {
  return root.querySelector('.ecran.fin') !== null;
}

function onHome(): boolean {
  return root.querySelector('.ecran.accueil') !== null;
}

function barWidth(): number {
  const inner = root.querySelector<HTMLElement>('.barre > div');
  if (!inner) throw new Error('pas de barre');
  return parseFloat(inner.style.width);
}

/** Répond à la carte affichée (juste ou faux), sans passer à la suivante. */
async function answerShown(right = true): Promise<void> {
  const c = shown()!;
  const it = c.item!;
  switch (c.type) {
    case 'discover':
      return;
    case 'recognize':
    case 'listen': {
      const target = right ? fr(it.fr) : choiceButtons().find((b) => b.textContent !== fr(it.fr))!.textContent!;
      choice(target).click();
      return;
    }
    case 'translate': {
      const target = right ? it.en : choiceButtons().find((b) => b.textContent !== it.en)!.textContent!;
      choice(target).click();
      button('Valider').click();
      return;
    }
    case 'order': {
      const words = tokens(it);
      const order = right ? words : [...words].reverse();
      for (const w of order) {
        const b = [...root.querySelectorAll<HTMLButtonElement>('.banque .mot')].find((x) => x.textContent === w)!;
        b.click();
      }
      button('Valider').click();
      return;
    }
    case 'speak':
      voice.heard.push(right ? [it.en] : []);
      button('Parler').click();
      await flush();
      return;
  }
}

/**
 * Passe à la carte suivante : par « Suivant » s'il est proposé (découvrir, réponse pas tout à fait juste), sinon la
 * séance y passe seule (bonne réponse). `card` : la carte répondue, pour ne jamais toucher le « Suivant » de la
 * suivante si elle est déjà là.
 */
async function moveOn(card = root.querySelector('[data-carte]')): Promise<void> {
  if (root.querySelector('[data-carte]') === card) findButton('Suivant')?.click();
  await flush();
}

/** Mène la séance au bout en répondant juste ; renvoie les cartes vues. */
async function playToEnd(right: (n: number) => boolean = () => true): Promise<string[]> {
  const seen: string[] = [];
  for (let n = 0; n < 100 && !onDone(); n++) {
    const c = shown();
    if (!c) throw new Error('aucune carte affichée');
    const body = root.querySelector('[data-carte]');
    seen.push(`${c.type}:${c.item?.id}`);
    await answerShown(right(n));
    // Dire pas compris : un second essai.
    if (c.type === 'speak' && !right(n)) await answerShown(false);
    await moveOn(body);
  }
  return seen;
}

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('séance', () => {
  it('une séance de 3 cartes menée au bout enregistre la progression et arrive sur la fin', async () => {
    const app = await open([card('discover', HELLO), card('recognize', HELLO), card('listen', HELLO)]);
    const seen = await playToEnd();
    expect(seen).toEqual(['discover:t1-l1-hello', 'recognize:t1-l1-hello', 'listen:t1-l1-hello']);
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    expect(saved.items[HELLO.id]).toEqual({ level: 1, due: '2026-12-02', known: false, misses: 0, last: 'listen' });
    expect(saved.lastDailyDone).toBe(TODAY);
    expect(saved.daysVisited).toEqual([TODAY]);
    expect(app.progress).toEqual(saved);
    // Les nouveautés du jour, avec un bouton pour les écouter.
    expect(root.textContent).toContain('Hello');
    expect(root.textContent).toContain('Bonjour');
    voice.calls = [];
    button(T.done.listenTo('Hello')).click();
    expect(voice.spoken()).toEqual(['Hello']);
  });

  it('une mauvaise réponse montre la bonne, la dit, et la carte revient plus tard', async () => {
    const base = { ...emptyProgress(), items: { [HELLO.id]: dueState(3), [FINE.id]: dueState(3) } };
    // Deux sortes différentes : la carte ratée revient plus loin sans coller une carte de même sorte.
    await open([card('recognize', HELLO), card('translate', FINE)], base);
    voice.calls = [];
    choice('Au revoir').click();
    expect(choice('Au revoir').classList.contains('etat-faux')).toBe(true);
    expect(choice('Bonjour').classList.contains('etat-juste')).toBe(true);
    expect(choiceButtons().every((b) => b.disabled)).toBe(true);
    expect(root.textContent).toContain('Pas tout à fait');
    expect(root.textContent).toContain('La bonne réponse');
    expect(voice.spoken()).toContain('Hello');
    expect(document.activeElement).toBe(button('Suivant'));

    button('Suivant').click();
    await flush();
    const seen = await playToEnd();
    expect(seen).toEqual(['translate:t1-l1-fine', 'recognize:t1-l1-hello']);
    const saved = await loadProgress(store);
    expect(saved.items[HELLO.id].level).toBe(1);
    expect(saved.items[FINE.id].level).toBe(4);
  });

  it('une bonne réponse : un message court, la bonne réponse en vert, pas de retour de la carte', async () => {
    await open([card('recognize', HELLO)], { ...emptyProgress(), items: { [HELLO.id]: dueState(2) } });
    choice('Bonjour').click();
    expect(choice('Bonjour').classList.contains('etat-juste')).toBe(true);
    expect(root.querySelector('.etat-faux')).toBeNull();
    const message = root.querySelector('[aria-live="polite"]')!.textContent ?? '';
    expect(T.session.right.some((m) => message.includes(m))).toBe(true);
    // Pas de « Suivant » : la séance passe seule à la suite.
    expect(findButton('Suivant')).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
  });

  it('deux appuis rapides sur deux réponses différentes : seul le premier compte', async () => {
    const base = { ...emptyProgress(), items: { [HELLO.id]: dueState(2) } };
    await open([card('recognize', HELLO)], base);
    choice('Bonjour').click();
    choice('Au revoir').click();
    expect(root.querySelector('.etat-faux')).toBeNull();
    expect(root.textContent).not.toContain('Pas tout à fait');
    // Le second appui ne saute rien non plus : la suite vient une fois.
    expect(findButton('Suivant')).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[HELLO.id].level).toBe(3);
  });

  it('chaque nouvelle carte remet la page en haut ; à son arrivée, « Suivant » prend le focus sans faire défiler', async () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await open([card('discover', HELLO), card('discover', GOODBYE), card('discover', FINE)]);
    for (let n = 0; n < 2; n++) {
      scroll.mockClear();
      focus.mockClear();
      button('Suivant').click();
      await flush();
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll).toHaveBeenCalledWith(0, 0);
      expect(focus).toHaveBeenCalled();
      for (const call of focus.mock.calls) expect(call[0]).toEqual({ preventScroll: true });
    }
  });

  it("un enregistrement qui échoue n'empêche rien et ne laisse aucune erreur en suspens", async () => {
    const app = await open([card('discover', HELLO), card('discover', GOODBYE)]);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(app, 'save').mockRejectedValue(new Error('disque plein'));
    setVisibility('hidden');
    setVisibility('visible');
    button('Suivant').click();
    await flush();
    button('Arrêter la séance').click();
    await flush();
    expect(onHome()).toBe(true);
    expect(warn).toHaveBeenCalled();
  });

  it('le français du contenu ne laisse jamais « ? » seul à la ligne', async () => {
    await open([card('discover', HOW)]);
    const french = root.querySelector('.francais')!.textContent!;
    expect(french).toBe(fr(HOW.fr));
    expect(french).toContain(' ?');
  });

  it('une carte épeler ne porte que son rang : shown() la lit sans erreur', async () => {
    await open([spellCard(HELLO, seeded(1))], { ...emptyProgress(), seenIntros: ['spell'] });
    expect(shown()).toEqual({ type: 'spell', item: null });
  });

  it('une carte sans écran ne bloque rien : notée, elle est retirée sans résultat ; un jeu passé compte comme fait', async () => {
    const base = {
      ...emptyProgress(),
      items: { [HELLO.id]: dueState(2), [FINE.id]: dueState(4) },
      seenIntros: ['match'],
    };
    const game: Card = { type: 'match', item: GOODBYE, choices: [], group: [GOODBYE, HELLO] };
    // Toutes les cartes notées ont maintenant un écran : un type inconnu tient lieu de carte notée sans écran.
    const noScreen = { type: 'inconnu' as CardType, item: FINE, choices: [] };
    await open([card('recognize', HELLO), noScreen, game], base);
    expect(shown()?.type).toBe('recognize');
    choice(fr(HELLO.fr)).click();
    await moveOn();
    // Les jeux ont maintenant leur écran : celui-ci est passé, il compte comme fait.
    expect(shown()?.type).toBe('match');
    button(T.games.skip).click();
    await flush();
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    expect(saved.items[HELLO.id].level).toBe(3);
    expect(saved.items[FINE.id]).toEqual(dueState(4));
    expect(saved.items[GOODBYE.id]).toBeUndefined();
  });

  it.each(['croix', 'retour'] as const)(
    '%s après la réponse à la dernière carte : la séance est finie comme par « Suivant »',
    async (way) => {
      const app = await open([card('recognize', HELLO)], { ...emptyProgress(), items: { [HELLO.id]: dueState(2) } });
      choice(fr(HELLO.fr)).click();
      if (way === 'croix') button(T.session.close).click();
      else app.back();
      await flush();
      expect(onDone()).toBe(true);
      const saved = await loadProgress(store);
      expect(saved.lastDailyDone).toBe(TODAY);
      expect(saved.items[HELLO.id].level).toBe(3);
    },
  );

  it.each(['croix', 'retour'] as const)(
    '%s après la réponse à une carte qui n’est pas la dernière : accueil, enregistrement partiel',
    async (way) => {
      const base = { ...emptyProgress(), items: { [HELLO.id]: dueState(2), [FINE.id]: dueState(2) } };
      const app = await open([card('recognize', HELLO), card('recognize', FINE)], base);
      choice(fr(HELLO.fr)).click();
      if (way === 'croix') button(T.session.close).click();
      else app.back();
      await flush();
      expect(onHome()).toBe(true);
      const saved = await loadProgress(store);
      expect(saved.lastDailyDone).not.toBe(TODAY);
      expect(saved.items[HELLO.id].level).toBe(3);
      expect(saved.items[FINE.id]).toEqual(dueState(2));
    },
  );

  it('la croix sur la dernière carte pas encore répondue : accueil, rien de fini', async () => {
    await open([card('recognize', HELLO)], { ...emptyProgress(), items: { [HELLO.id]: dueState(2) } });
    button(T.session.close).click();
    await flush();
    expect(onHome()).toBe(true);
    expect((await loadProgress(store)).lastDailyDone).not.toBe(TODAY);
  });

  it("séance sans carte ouverte par erreur : retour direct à l'accueil", async () => {
    await open([]);
    expect(onHome()).toBe(true);
  });

  it('la barre de progression ne recule jamais, même quand une carte ratée revient', async () => {
    const base = { ...emptyProgress(), items: { [HELLO.id]: dueState(3), [FINE.id]: dueState(3) } };
    await open([card('recognize', HELLO), card('recognize', FINE), card('listen', FINE)], base);
    const widths = [barWidth()];
    const bar = root.querySelector('.barre')!;
    expect(bar.getAttribute('aria-label')).toBe('Avancement de la séance');
    for (let n = 0; n < 10 && !onDone(); n++) {
      // Une erreur sur la deuxième carte : la file s'allonge, l'avancement brut recule.
      await answerShown(n !== 1);
      widths.push(barWidth());
      await moveOn();
      if (!onDone()) widths.push(barWidth());
    }
    expect(onDone()).toBe(true);
    for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThanOrEqual(widths[i - 1]);
  });
});

describe('les cartes', () => {
  it('découvrir : anglais, français, aide, son tout seul à la vitesse réglée, tortue toujours lente', async () => {
    const p = emptyProgress();
    p.settings.slowVoice = false;
    await open([card('discover', HELLO)], p);
    expect(root.textContent).toContain('Hello');
    expect(root.textContent).toContain('Bonjour');
    expect(root.textContent).toContain(HELLO.say);
    expect(voice.calls).toContainEqual({ method: 'speak', text: 'Hello', slow: false });
    voice.calls = [];
    button('Écouter lentement').click();
    button('Écouter').click();
    expect(voice.calls).toEqual([
      { method: 'speak', text: 'Hello', slow: true },
      { method: 'speak', text: 'Hello', slow: false },
    ]);
  });

  it('voix lente réglée : le son de la carte part lentement', async () => {
    const p = emptyProgress();
    p.settings.slowVoice = true;
    await open([card('discover', HELLO)], p);
    expect(voice.calls).toContainEqual({ method: 'speak', text: 'Hello', slow: true });
  });

  it("écouter : l'anglais est dit mais pas affiché, « Réécouter » le redit", async () => {
    await open([card('listen', HELLO)], { ...emptyProgress(), items: { [HELLO.id]: dueState(3) } });
    expect(voice.spoken()).toEqual(['Hello']);
    const body = root.querySelector('[data-carte]')!;
    expect(body.textContent).not.toContain('Hello');
    expect(root.textContent).not.toContain(HELLO.say);
    button('Réécouter').click();
    expect(voice.spoken()).toEqual(['Hello', 'Hello']);
  });

  it('traduire : un premier appui choisit et lit, « Valider » confirme', async () => {
    await open([card('translate', HELLO)], { ...emptyProgress(), items: { [HELLO.id]: dueState(4) } });
    expect(root.textContent).toContain('Bonjour');
    expect(voice.spoken()).toEqual([]);
    expect(button('Valider').disabled).toBe(true);
    choice('Goodbye').click();
    expect(voice.spoken()).toEqual(['Goodbye']);
    expect(choice('Goodbye').getAttribute('aria-pressed')).toBe('true');
    expect(findButton('Suivant')).toBeUndefined();
    choice('Hello').click();
    expect(voice.spoken()).toEqual(['Goodbye', 'Hello']);
    expect(choice('Goodbye').getAttribute('aria-pressed')).toBe('false');
    button('Valider').click();
    expect(choice('Hello').classList.contains('etat-juste')).toBe(true);
    expect(choiceButtons().every((b) => b.disabled)).toBe(true);
    expect(findButton('Suivant')).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[HELLO.id].level).toBe(5);
  });

  it('remettre dans l’ordre : les mots montent et redescendent, « Valider » quand tout est monté', async () => {
    await open([card('order', HOW)], { ...emptyProgress(), items: { [HOW.id]: dueState(3) } });
    const words = tokens(HOW);
    const bank = () => [...root.querySelectorAll<HTMLButtonElement>('.banque .mot')].map((b) => b.textContent);
    const placed = () => [...root.querySelectorAll<HTMLButtonElement>('.phrase-ordre .mot')].map((b) => b.textContent);
    expect([...bank()].sort()).toEqual([...words].sort());
    expect(bank()).not.toEqual(words);
    expect(button('Valider').disabled).toBe(true);

    const tap = (zone: string, w: string) =>
      [...root.querySelectorAll<HTMLButtonElement>(`${zone} .mot`)].find((b) => b.textContent === w)!.click();
    tap('.banque', words[1]);
    expect(placed()).toEqual([words[1]]);
    tap('.phrase-ordre', words[1]);
    expect(placed()).toEqual([]);
    for (const w of words) tap('.banque', w);
    expect(placed()).toEqual(words);
    expect(button('Valider').disabled).toBe(false);
    button('Valider').click();
    expect(root.querySelector('.phrase-ordre.etat-juste')).not.toBeNull();
    expect(findButton('Suivant')).toBeUndefined();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[HOW.id].level).toBe(4);
  });

  it('remettre dans l’ordre, faux : la bonne phrase est montrée et dite', async () => {
    await open([card('order', HOW)], { ...emptyProgress(), items: { [HOW.id]: dueState(3) } });
    voice.calls = [];
    await answerShown(false);
    expect(root.querySelector('.phrase-ordre.etat-faux')).not.toBeNull();
    expect(root.textContent).toContain('Pas tout à fait');
    expect(voice.spoken()).toEqual([HOW.en]);
  });
});

describe('répéter au micro', () => {
  const learned = (): Progress => ({ ...emptyProgress(), items: { [HELLO.id]: { level: 2, due: '2026-12-05', known: false, misses: 0, last: null } } });

  it('canListen() faux : aucune carte à dire, la séance se termine normalement', async () => {
    voice.listening = false;
    await open([card('discover', HELLO), card('speak', HELLO), card('discover', GOODBYE), card('speak', GOODBYE)]);
    const seen = await playToEnd();
    expect(seen).toEqual(['discover:t1-l1-hello', 'discover:t1-l1-goodbye']);
    expect(root.querySelector('.micro')).toBeNull();
    expect(onDone()).toBe(true);
    expect(voice.calls.filter((c) => c.method === 'canListen')).toHaveLength(1);
    expect(voice.calls.some((c) => c.method === 'listen')).toBe(false);
  });

  it('canListen() qui ne répond jamais : un texte d’attente, puis après 10 secondes on passe sans message', async () => {
    voice.canListen = () => new Promise<boolean>(() => {});
    const app = await start(learned());
    vi.useFakeTimers();
    try {
      app.go({ name: 'session', plan: plan([card('speak', HELLO), card('discover', GOODBYE)]) });
      expect(root.textContent).toContain(T.session.wait);
      await vi.advanceTimersByTimeAsync(9_000);
      expect(shown()).toBeNull();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(shown()!.type).toBe('discover');
      expect(root.textContent).not.toContain(T.session.wait);
    } finally {
      vi.useRealTimers();
    }
  });

  it('canListen() vrai : le délai de secours ne retire plus rien ensuite', async () => {
    const app = await start(learned());
    vi.useFakeTimers();
    try {
      app.go({ name: 'session', plan: plan([card('speak', HELLO)]) });
      await vi.advanceTimersByTimeAsync(0);
      expect(shown()!.type).toBe('speak');
      await vi.advanceTimersByTimeAsync(20_000);
      expect(shown()!.type).toBe('speak');
    } finally {
      vi.useRealTimers();
    }
  });

  it('canListen() faux et la carte à dire en premier : on passe sans message', async () => {
    voice.listening = false;
    await open([card('speak', HELLO)], learned());
    expect(onDone()).toBe(true);
  });

  it('rien entendu deux fois : « Presque, écoute encore », le modèle redit, puis « Suivant » ; aucun niveau ne change', async () => {
    const base = learned();
    await open([card('speak', HELLO)], base);
    expect(root.textContent).toContain('Hello');
    expect(root.textContent).toContain('Bonjour');
    expect(root.textContent).toContain(HELLO.say);
    voice.calls = [];
    await answerShown(false);
    expect(root.textContent).toContain('Presque, écoute encore');
    expect(voice.spoken()).toEqual(['Hello']);
    expect(findButton('Suivant')).toBeUndefined();
    expect(button('Parler').disabled).toBe(false);
    await answerShown(false);
    expect(voice.calls.filter((c) => c.method === 'listen')).toHaveLength(2);
    button('Suivant').click();
    await flush();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items).toEqual(base.items);
  });

  it('phrase reconnue : « Bien dit ! », sans « Suivant », puis la suite', async () => {
    // Les délais de l'appli : le bravo reste le temps de le lire ; l'appui sur la carte compte tout de suite (le
    // court instant où il ne compte pas est vérifié dans auto-next.test.ts).
    setAutoNextDelays(AUTO_NEXT_MIN, AUTO_NEXT_MAX, 0);
    await open([card('speak', HELLO)], learned());
    voice.heard.push(['hello']);
    button('Parler').click();
    expect(root.textContent).toContain("Je t'écoute");
    expect(button('Parler').disabled).toBe(true);
    await flush();
    expect(root.textContent).toContain(T.cards.spokeWell);
    expect(findButton('Suivant')).toBeUndefined();
    expect(onDone()).toBe(false);
    // Un appui sur la carte n'attend pas la fin du délai.
    root.querySelector<HTMLElement>('[data-carte]')!.click();
    await flush();
    expect(onDone()).toBe(true);
  });

  it('reconnaissance impossible (null) au premier essai : aucun message, les cartes à dire sont retirées', async () => {
    const base = learned();
    await open([card('speak', HELLO), card('discover', GOODBYE), card('speak', GOODBYE)], base);
    voice.heard.push(null);
    button('Parler').click();
    await flush();
    expect(root.textContent).not.toContain(T.cards.spokeAlmost);
    expect(root.textContent).not.toContain(T.cards.spokeWell);
    expect(shown()).toEqual({ type: 'discover', item: GOODBYE });
    const seen = await playToEnd();
    expect(seen).toEqual(['discover:t1-l1-goodbye']);
    expect(voice.calls.filter((c) => c.method === 'listen')).toHaveLength(1);
    expect((await loadProgress(store)).items[HELLO.id]).toEqual(base.items[HELLO.id]);
  });

  it('reconnaissance impossible (null) au second essai : on passe aussi sans message', async () => {
    await open([card('speak', HELLO), card('discover', GOODBYE)], learned());
    voice.heard.push([], null);
    button('Parler').click();
    await flush();
    expect(root.textContent).toContain(T.cards.spokeAlmost);
    button('Parler').click();
    await flush();
    expect(shown()).toEqual({ type: 'discover', item: GOODBYE });
    expect(root.textContent).not.toContain(T.cards.spokeAlmost);
  });

  it('pendant l’écoute, « Écouter » est désactivé, puis revient', async () => {
    await open([card('speak', HELLO)], learned());
    let hear: (h: string[] | null) => void = () => {};
    voice.listen = () => new Promise((r) => (hear = r));
    const listenBtn = button('Écouter');
    expect(listenBtn.disabled).toBe(false);
    button('Parler').click();
    await flush();
    expect(listenBtn.disabled).toBe(true);
    hear([]);
    await flush();
    expect(listenBtn.disabled).toBe(false);
  });

  it('après « Presque », le micro ne revient qu’une fois le modèle redit en entier', async () => {
    await open([card('speak', HELLO)], learned());
    let ended: () => void = () => {};
    voice.speak = () => new Promise<void>((r) => (ended = r));
    voice.heard.push([]);
    button('Parler').click();
    await flush();
    expect(root.textContent).toContain(T.cards.spokeAlmost);
    expect(button('Parler').disabled).toBe(true);
    ended();
    await flush();
    expect(button('Parler').disabled).toBe(false);
  });

  it('après « Presque », si la voix ne dit jamais avoir fini, le micro revient au bout de 4 secondes', async () => {
    const app = await start(learned());
    voice.speak = () => new Promise<void>(() => {});
    vi.useFakeTimers();
    try {
      app.go({ name: 'session', plan: plan([card('speak', HELLO)]) });
      await vi.advanceTimersByTimeAsync(0);
      voice.heard.push([]);
      button('Parler').click();
      await vi.advanceTimersByTimeAsync(3_900);
      expect(root.textContent).toContain(T.cards.spokeAlmost);
      expect(button('Parler').disabled).toBe(true);
      await vi.advanceTimersByTimeAsync(100);
      expect(button('Parler').disabled).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('« Je ne peux pas parler maintenant » saute toutes les cartes à dire', async () => {
    await open([card('speak', HELLO), card('discover', GOODBYE), card('speak', GOODBYE)], learned());
    button('Je ne peux pas parler maintenant').click();
    await flush();
    const seen = await playToEnd();
    expect(seen).toEqual(['discover:t1-l1-goodbye']);
    expect(voice.calls.filter((c) => c.method === 'canListen')).toHaveLength(1);
  });
});

describe('sans voix', () => {
  it('speak ne fait rien et hasEnglishVoice() est faux : la séance se termine normalement', async () => {
    voice.englishVoice = false;
    voice.speak = () => new Promise<void>(() => {});
    const base = { ...emptyProgress(), items: { [FINE.id]: dueState(2) } };
    await open(
      [card('discover', HELLO), card('recognize', HELLO), card('listen', FINE), card('translate', HELLO), card('order', HOW)],
      { ...base, items: { ...base.items, [HOW.id]: dueState(3) } },
    );
    await playToEnd();
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).items[HELLO.id]).toBeDefined();
  });
});

describe('sans voix anglaise sur le téléphone', () => {
  const key = (c: Card): string => `${c.type}:${c.item.id}`;

  /**
   * Une vraie séance du jour, jouée au bout avec toutes ses sortes de cartes (vrai ou faux, mot manquant, épeler,
   * scène, comprendre, fabriquer, répondre, jeu) ; le micro ne peut pas écouter, les cartes dire sont retirées.
   */
  async function daily(hasVoice: boolean | null, progress?: Progress): Promise<{ plan: SessionPlan; seen: string[] }> {
    voice.listening = false;
    if (hasVoice === null) voice.hasEnglishVoice = () => new Promise<boolean>(() => {});
    else voice.englishVoice = hasVoice;
    const app = await startSettled(progress);
    expect(app.hasVoice).toBe(hasVoice);
    const p = planDaily(app.progress, TODAY, seeded(1));
    app.go({ name: 'session', plan: p });
    await flush();
    const seen: string[] = [];
    await playSessionToEnd(root, { seen });
    expect(onDone()).toBe(true);
    return { plan: p, seen };
  }

  /** Une progression où les deux premières leçons sont vues, faites et à revoir : la séance a de tout. */
  function twoLessons(): Progress {
    const p = emptyProgress();
    for (const l of allLessons().slice(0, 2)) for (const it of l.items) p.items[it.id] = dueState(2);
    p.lessonsDone = allLessons().slice(0, 2).map((l) => l.id);
    p.scenesHeard = ['t1-s1', 't1-s2'];
    p.seenIntros = ['truefalse', 'gap', 'spell', 'match', 'memory', 'hear', 'build', 'reply'];
    return p;
  }

  it('séance du jour sans voix : la version sans écoute est jouée au bout, toutes ses cartes affichées', async () => {
    const { plan, seen } = await daily(false, twoLessons());
    for (const t of ['listen', 'spell', 'hear']) expect(seen).not.toContain(t);
    const voiceless = plan.voiceless!.filter((c) => c.type !== 'speak').map((c) => c.type);
    expect(seen).toEqual(voiceless);
    for (const t of ['build', 'reply']) expect(seen).toContain(t);
  });

  it('séance du jour sans voix, première séance : la scène se lit, puis les découvertes', async () => {
    const { plan, seen } = await daily(false);
    expect(seen[0]).toBe('scene');
    expect(seen).toEqual(plan.voiceless!.filter((c) => c.type !== 'speak').map((c) => c.type));
  });

  it.each([true, null])('voix présente ou pas encore connue (%s) : la séance est jouée telle quelle', async (hasVoice) => {
    const { plan, seen } = await daily(hasVoice, twoLessons());
    expect(seen).toEqual(plan.cards.filter((c) => c.type !== 'speak').map((c) => c.type));
    for (const t of ['hear', 'build', 'reply']) expect(seen).toContain(t);
  });

  it('un plan fait à la main sans voix : écouter devient reconnaître, texte affiché', async () => {
    voice.englishVoice = false;
    const app = await startSettled({ ...emptyProgress(), items: { [FINE.id]: dueState(3), [HELLO.id]: dueState(1), [HOW.id]: dueState(2) } });
    app.go({ name: 'session', plan: plan([card('listen', FINE), card('order', HOW), card('recognize', HELLO), card('listen', HELLO)]) });
    await flush();
    expect(shown()).toEqual({ type: 'recognize', item: FINE });
    expect(root.textContent).toContain(FINE.en);
    const seen = await playToEnd();
    expect(seen).toEqual(['recognize:t1-l1-fine', 'order:t1-l1-how-are-you', 'recognize:t1-l1-hello']);
  });
  it.each([false, true])('épeler, voix anglaise %s : sans voix elle devient traduire, avec voix elle reste', async (has) => {
    voice.englishVoice = has;
    const p = { ...emptyProgress(), items: { [HELLO.id]: dueState(4) }, seenIntros: ['spell' as CardType] };
    const app = await startSettled(p);
    expect(app.hasVoice).toBe(has);
    app.go({ name: 'session', plan: plan([spellCard(HELLO, seeded(1))]) });
    await flush();
    expect(shown()).toEqual(has ? { type: 'spell', item: null } : { type: 'translate', item: HELLO });
  });
});

describe('voix pas encore confirmée', () => {
  it('une séance ouverte pendant la confirmation garde ses cartes écouter', async () => {
    voice.englishVoice = false;
    vi.useFakeTimers();
    try {
      const app = await start();
      await vi.advanceTimersByTimeAsync(0);
      expect(app.hasVoice).toBeNull();
      app.go({ name: 'session', plan: plan([card('listen', FINE), card('recognize', HELLO)]) });
      await vi.advanceTimersByTimeAsync(5_000);
      expect(app.hasVoice).toBe(false);
      expect(shown()).toEqual({ type: 'listen', item: FINE });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('séance à cheval sur minuit', () => {
  it('commencée avant minuit, finie après : tout compte pour le jour du début', async () => {
    clock = new Date(2026, 11, 1, 23, 59, 0);
    await open([card('discover', HELLO), card('recognize', HELLO)]);
    button('Suivant').click();
    await flush();
    clock = new Date(2026, 11, 2, 0, 1, 0);
    setVisibility('hidden');
    await flush();
    expect((await loadProgress(store)).items[HELLO.id].due).toBe('2026-12-02');
    setVisibility('visible');
    await playToEnd();
    const saved = await loadProgress(store);
    expect(saved.lastDailyDone).toBe(TODAY);
    expect(saved.items[HELLO.id].due).toBe('2026-12-02');
    expect(saved.daysVisited).toEqual([TODAY]);
  });
});

describe('arrêter en cours', () => {
  const cards = () => [card('discover', HELLO), card('discover', GOODBYE), card('recognize', HELLO), card('recognize', GOODBYE)];

  it.each(['croix', 'retour'])('%s à mi-séance : nouveautés gardées, lastDailyDone inchangé, accueil', async (how) => {
    const app = await open(cards());
    button('Suivant').click();
    await flush();
    button('Suivant').click();
    await flush();
    expect(shown()!.type).toBe('recognize');
    if (how === 'croix') button('Arrêter la séance').click();
    else app.back();
    await flush();
    expect(onHome()).toBe(true);
    const saved = await loadProgress(store);
    expect(Object.keys(saved.items).sort()).toEqual([GOODBYE.id, HELLO.id].sort());
    expect(saved.lastDailyDone).toBeNull();
    expect(voice.calls.at(-1)).toEqual({ method: 'stop' });
  });

  it('mise en arrière-plan deux fois puis fin : même progression que sans', async () => {
    const base = { ...emptyProgress(), items: { [FINE.id]: dueState(2) } };
    const run = async (hide: boolean): Promise<Progress> => {
      document.body.innerHTML = '<div id="app"></div>';
      root = document.getElementById('app')!;
      store = memoryStore();
      voice = fakeVoice();
      await open([card('discover', HELLO), card('recognize', FINE), card('recognize', HELLO)], base);
      button('Suivant').click();
      await flush();
      if (hide) {
        setVisibility('hidden');
        await flush();
        const partial = await loadProgress(store);
        expect(partial.items[HELLO.id]).toBeDefined();
        expect(partial.lastDailyDone).toBeNull();
        expect(shown()!.item!.id).toBe(FINE.id);
        setVisibility('visible');
        setVisibility('hidden');
        await flush();
        setVisibility('visible');
      }
      await playToEnd((n) => n !== 0);
      return loadProgress(store);
    };
    const plain = await run(false);
    const hidden = await run(true);
    expect(hidden).toEqual(plain);
    expect(hidden.lastDailyDone).toBe(TODAY);
    expect(hidden.items[FINE.id].level).toBe(1);
  });

  it("après avoir quitté la séance, la mise en arrière-plan n'enregistre plus rien", async () => {
    await open(cards());
    button('Suivant').click();
    await flush();
    button('Arrêter la séance').click();
    await flush();
    const set = vi.spyOn(store, 'set');
    setVisibility('hidden');
    await flush();
    expect(set).not.toHaveBeenCalled();
  });
});

describe('écran de fin', () => {
  it('révision seule : félicitations sans liste, « Continuer » lance une séance du jour', async () => {
    const app = await open([card('recognize', HELLO)], { ...emptyProgress(), items: { [HELLO.id]: dueState(2) } });
    await playToEnd();
    expect(root.querySelector('.nouveautes')).toBeNull();
    expect(root.querySelector('.titre')!.textContent).not.toBe('');
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    button('Continuer').click();
    const screen = go.mock.calls[0][0];
    expect(screen.name).toBe('session');
    if (screen.name === 'session') expect(screen.plan.kind).toBe('daily');
  });

  it("« C'est bon pour aujourd'hui » ramène à l'accueil", async () => {
    await open([card('discover', HELLO)]);
    await playToEnd();
    button("C'est bon pour aujourd'hui").click();
    expect(onHome()).toBe(true);
  });

  it('après une leçon, « Continuer » ouvre la leçon suivante', async () => {
    const lessons = allLessons();
    const first = lessons[0];
    const app = await open(first.items.map((it) => card('discover', it)), undefined, 'lesson');
    await playToEnd();
    expect(root.querySelectorAll('.nouveautes li')).toHaveLength(first.items.length);
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    button('Continuer').click();
    const screen = go.mock.calls[0][0];
    expect(screen.name).toBe('session');
    if (screen.name !== 'session') return;
    expect(screen.plan.kind).toBe('lesson');
    expect(screen.plan.lessonId).toBe(lessons[1].id);
  });

  it('tout le programme vient d’être fini : un message particulier', async () => {
    const lessons = allLessons();
    const all = lessons.flatMap((l) => l.items);
    const last = all[all.length - 1];
    const p = emptyProgress();
    for (const it of all) if (it.id !== last.id) p.items[it.id] = { level: 2, due: '2027-01-01', known: false, misses: 0, last: null };
    p.lessonsDone = lessons.slice(0, -1).map((l) => l.id);
    await open([card('discover', last)], p);
    await playToEnd();
    expect(root.textContent).toContain('Tu as découvert tous les mots du programme');
    expect(findButton('Continuer')).toBeDefined();
  });

  it('séance ordinaire : pas de message de programme fini', async () => {
    await open([card('discover', HELLO)]);
    await playToEnd();
    expect(root.textContent).not.toContain('tous les mots du programme');
  });

  it('une tuile montre combien de mots ont été découverts, rien quand il n’y en a aucun', async () => {
    await open([card('discover', HELLO), card('discover', GOODBYE)]);
    await playToEnd();
    expect(root.querySelector('.fin .tuile-nombre')!.textContent).toBe('2');
    expect(root.querySelector('.fin .tuile-nom')!.textContent).toBe(T.done.discovered(2));

    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
    await open([card('recognize', HELLO)], { ...emptyProgress(), items: { [HELLO.id]: dueState(2) } });
    await playToEnd();
    expect(onDone()).toBe(true);
    expect(root.querySelector('.fin .tuile')).toBeNull();
  });
});

describe('dessin de la séance', () => {
  const surtitle = (): string | null | undefined => root.querySelector('[data-carte] .surtitre')?.textContent;
  const learnedAll = (): Progress => ({
    ...emptyProgress(),
    items: { [HELLO.id]: dueState(3), [HOW.id]: dueState(3), [FINE.id]: dueState(3) },
  });

  it('ni la séance ni l’écran de fin n’affichent la barre d’onglets', async () => {
    await open([card('discover', HELLO), card('recognize', HELLO)]);
    expect(root.querySelector('.onglets')).toBeNull();
    button('Suivant').click();
    await flush();
    expect(root.querySelector('.onglets')).toBeNull();
    await playToEnd();
    expect(onDone()).toBe(true);
    expect(root.querySelector('.onglets')).toBeNull();
  });

  it('la croix est dans l’en-tête, avec la barre de progression', async () => {
    await open([card('discover', HELLO)]);
    const close = button(T.session.close);
    expect(close.closest('header.seance-haut')).not.toBeNull();
    expect(close.querySelector('svg[data-icone="close"]')).not.toBeNull();
    expect(root.querySelector('header.seance-haut .barre')).not.toBeNull();
  });

  it('chaque type de carte affiche son surtitre', async () => {
    expect(HELLO.kind).toBe('word');
    expect(HOW.kind).toBe('phrase');
    const cases: [Card, string][] = [
      [card('discover', HELLO), T.cards.titles.discover.word],
      [card('discover', HOW), T.cards.titles.discover.phrase],
      [card('recognize', HELLO), T.cards.titles.recognize.word],
      [card('recognize', HOW), T.cards.titles.recognize.phrase],
      [card('listen', FINE), T.cards.titles.listen],
      [card('translate', HELLO), T.cards.titles.translate],
      [card('order', HOW), T.cards.titles.order],
      [card('speak', HELLO), T.cards.titles.speak],
    ];
    await open(
      cases.map(([c]) => c),
      learnedAll(),
    );
    const seen: string[] = [];
    for (const [c, title] of cases) {
      expect(shown()).toEqual({ type: c.type, item: c.item });
      expect(surtitle(), `${c.type}:${c.item.id}`).toBe(title);
      seen.push(title);
      const body = root.querySelector('[data-carte]');
      await answerShown(true);
      await moveOn(body);
    }
    expect(onDone()).toBe(true);
    expect(seen).toHaveLength(8);
  });

  it('le mot est dans une carte teintée, et les choix en dessous, hors de cette carte', async () => {
    await open([card('recognize', HELLO)], learnedAll());
    const tinted = root.querySelector('[data-carte] .carte')!;
    expect(tinted.querySelector('.vedette')!.textContent).toBe('Hello');
    expect(tinted.querySelector('.choix')).toBeNull();
    expect(choiceButtons()).toHaveLength(3);
  });

  it('après une réponse, le choix juste porte une coche, et lui seul', async () => {
    await open([card('recognize', HELLO), card('translate', FINE)], learnedAll());
    expect(root.querySelector('[data-carte] svg[data-icone="check"]')).toBeNull();
    choice('Au revoir').click();
    expect(choice('Bonjour').querySelector('svg[data-icone="check"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-carte] .choix svg[data-icone="check"]')).toHaveLength(1);
    button('Suivant').click();
    await flush();
    choice(FINE.en).click();
    expect(root.querySelector('[data-carte] .choix svg[data-icone="check"]')).toBeNull();
    button('Valider').click();
    expect(choice(FINE.en).querySelector('svg[data-icone="check"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-carte] .choix svg[data-icone="check"]')).toHaveLength(1);
  });

  it('le retour est un bandeau : le message seul quand c’est juste, avec « Suivant » quand ce ne l’est pas', async () => {
    await open([card('recognize', HELLO), card('recognize', FINE)], learnedAll());
    choice('Bonjour').click();
    let band = root.querySelector<HTMLElement>('[data-carte] .bandeau')!;
    expect(band.classList.contains('etat-juste')).toBe(true);
    expect(T.session.right.some((m) => (band.textContent ?? '').includes(m))).toBe(true);
    expect(findButton('Suivant')).toBeUndefined();
    expect(band.closest('[aria-live="polite"]')).not.toBeNull();
    await flush();

    choice('Bonjour').click();
    band = root.querySelector<HTMLElement>('[data-carte] .bandeau')!;
    expect(band.classList.contains('etat-faux')).toBe(true);
    expect(band.textContent).toContain(T.session.wrong);
    expect(band.textContent).toContain(T.cards.rightAnswer);
    expect(band.textContent).toContain(FINE.en);
    expect(band.contains(button('Suivant'))).toBe(true);
    // Le bandeau vient après les choix, jamais par-dessus.
    const last = choiceButtons().at(-1)!;
    expect(last.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('remettre dans l’ordre et dire : le retour est aussi un bandeau, sans « Suivant » quand c’est juste', async () => {
    // Les délais de l'appli : le bandeau reste le temps de le regarder ; un appui sur la carte fait passer tout de
    // suite (le court instant où il ne compte pas est vérifié dans auto-next.test.ts).
    setAutoNextDelays(AUTO_NEXT_MIN, AUTO_NEXT_MAX, 0);
    await open([card('order', HOW), card('speak', HELLO)], learnedAll());
    await answerShown(true);
    let band = root.querySelector<HTMLElement>('[data-carte] .bandeau')!;
    expect(band.classList.contains('etat-juste')).toBe(true);
    expect(findButton('Suivant')).toBeUndefined();
    await flush();
    expect(shown()?.type).toBe('order');
    root.querySelector<HTMLElement>('[data-carte]')!.click();
    await flush();

    await answerShown(true);
    band = root.querySelector<HTMLElement>('[data-carte] .bandeau')!;
    expect(band.classList.contains('etat-juste')).toBe(true);
    expect(band.textContent).toContain(T.cards.spokeWell);
    expect(findButton('Suivant')).toBeUndefined();
    root.querySelector<HTMLElement>('[data-carte]')!.click();
    await flush();
    expect(onDone()).toBe(true);
  });

  it('dire : le micro montre qu’il écoute, puis ne le montre plus', async () => {
    await open([card('speak', HELLO)], learnedAll());
    let hear: (h: string[] | null) => void = () => {};
    voice.listen = () => new Promise((r) => (hear = r));
    const mic = button(T.cards.mic);
    expect(mic.classList.contains('micro-ecoute')).toBe(false);
    mic.click();
    await flush();
    expect(mic.classList.contains('micro-ecoute')).toBe(true);
    hear([]);
    await flush();
    expect(mic.classList.contains('micro-ecoute')).toBe(false);
  });
});

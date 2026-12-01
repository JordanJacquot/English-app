import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { planLesson, type SessionPlan } from '../../src/core/session';
import { allLessons, findItem } from '../../src/content';
import type { Item, Lesson } from '../../src/content/types';
import { DIALOGUES, findDialogue } from '../../src/content/dialogues';
import type { Dialogue } from '../../src/content/dialogues/types';
import { NEXT_TURN_DELAY } from '../../src/ui/screens/dialogue';
import { fr } from '../../src/ui/dom';
import { T } from '../../src/ui/texts';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { playSessionToEnd } from '../helpers/play';
import { seeded } from '../helpers/rng';

const now = () => new Date(2026, 11, 1, 10, 0, 0);

let root: HTMLElement;
let voice: FakeVoice;
let store: MemoryStore;

const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

beforeEach(() => {
  vi.useFakeTimers();
  document.documentElement.className = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  voice = fakeVoice();
  store = memoryStore();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (originalScrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
  else delete (Element.prototype as unknown as Record<string, unknown>).scrollIntoView;
});

/** Laisse passer les promesses en attente et `ms` millisecondes de l'horloge simulée. */
async function wait(ms = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

const D1 = findDialogue('t1-d1')!;

/** Une progression où la présentation « Nouveau jeu » des conversations a déjà été vue. */
function seen(p: Progress = emptyProgress()): Progress {
  return { ...p, seenIntros: [...p.seenIntros, 'dialogue'] };
}

async function start(p?: Progress, seed = 1): Promise<App> {
  if (p) await saveProgress(store, p);
  const app = await startApp(root, { voice, store, rng: seeded(seed), now });
  await wait();
  return app;
}

async function open(id: string, p: Progress = seen(), seed = 1): Promise<App> {
  const app = await start(p, seed);
  app.go({ name: 'dialogue', id });
  await wait();
  return app;
}

function buttons(): HTMLButtonElement[] {
  return [...root.querySelectorAll('button')];
}

function button(text: string): HTMLButtonElement {
  const b = buttons().find((x) => (x.textContent ?? '').trim() === text || x.getAttribute('aria-label') === text);
  if (!b) throw new Error(`pas de bouton « ${text} » : ${buttons().map((x) => x.textContent).join(' | ')}`);
  return b;
}

function bubbles(): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('.bulle')];
}

function choices(): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('.conversation-choix .choix')];
}

function choice(en: string): HTMLButtonElement {
  const b = choices().find((x) => x.textContent === en);
  if (!b) throw new Error(`pas de réplique « ${en} » : ${choices().map((x) => x.textContent).join(' | ')}`);
  return b;
}

function validate(): HTMLButtonElement {
  return button(T.cards.validate);
}

function onHome(): boolean {
  return root.querySelector('.ecran.accueil') !== null;
}

/** Choisit la réplique `en` et la valide. */
async function reply(en: string): Promise<void> {
  choice(en).click();
  validate().click();
  await wait();
}

/** Mène la conversation au bout en choisissant toujours la bonne réplique. */
async function playRight(dialogue: Dialogue): Promise<void> {
  for (const turn of dialogue.turns) {
    if (turn.who === 'you') {
      await reply(turn.en);
      await wait(NEXT_TURN_DELAY);
    }
  }
}

describe('petite conversation : écran', () => {
  it('identifiant inconnu : retour à l’accueil, sans plantage', async () => {
    await open('t9-d9');
    expect(onHome()).toBe(true);
  });

  it('en-tête : la croix, le lieu en surtitre et le titre ; pas de barre d’onglets', async () => {
    await open(D1.id);
    const header = root.querySelector('.conversation-haut')!;
    expect(header.querySelector('button.fermer')!.getAttribute('aria-label')).toBe(T.dialogue.close);
    expect(header.querySelector('.surtitre')!.textContent).toBe(fr(D1.place));
    expect(header.querySelector('h1')!.textContent).toBe(fr(D1.title));
    expect(root.querySelector('nav.onglets')).toBeNull();
    expect(root.querySelector<HTMLElement>('main')!.dataset.conversation).toBe(D1.id);
  });

  it('la première réplique de l’autre personne : bulle à gauche, anglais dit, traduction, bouton pour réécouter', async () => {
    await open(D1.id);
    const [first] = bubbles();
    expect(bubbles()).toHaveLength(1);
    expect(first.dataset.qui).toBe('autre');
    expect(first.querySelector('.bulle-en')!.textContent).toBe(D1.turns[0].en);
    expect(first.querySelector('.bulle-en')!.getAttribute('lang')).toBe('en');
    expect(first.querySelector('.bulle-fr')!.textContent).toBe(fr(D1.turns[0].fr));
    expect(voice.calls).toContainEqual({ method: 'speak', text: D1.turns[0].en, slow: false });
    const before = voice.spoken().length;
    first.querySelector<HTMLButtonElement>('button')!.click();
    await wait();
    expect(voice.spoken().slice(before)).toEqual([D1.turns[0].en]);
    expect(first.querySelector('button')!.getAttribute('aria-label')).toBe(T.dialogue.listen);
  });

  it('la voix lente réglée s’applique aux répliques', async () => {
    const p = seen();
    await open(D1.id, { ...p, settings: { ...p.settings, slowVoice: true } });
    expect(voice.calls).toContainEqual({ method: 'speak', text: D1.turns[0].en, slow: true });
  });

  it('à son tour, tout de suite : les trois répliques mélangées, « Valider » éteint', async () => {
    await open(D1.id);
    const turn = D1.turns[1];
    expect(choices().map((c) => c.textContent).sort()).toEqual([turn.en, ...turn.wrong!].sort());
    for (const c of choices()) expect(c.getAttribute('lang')).toBe('en');
    expect(validate().disabled).toBe(true);
  });

  it('les répliques sont mélangées : la bonne n’est pas toujours à la même place', async () => {
    const places = new Set<number>();
    const right = D1.turns[1].en;
    for (let seed = 1; seed <= 12; seed++) {
      document.body.innerHTML = '<div id="app"></div>';
      root = document.getElementById('app')!;
      await open(D1.id, seen(), seed);
      places.add(choices().findIndex((c) => c.textContent === right));
    }
    expect(places.size).toBe(3);
  });

  it('un appui sur une réplique la choisit et la fait entendre ; « Valider » s’allume', async () => {
    await open(D1.id);
    const turn = D1.turns[1];
    const before = voice.spoken().length;
    choice(turn.wrong![0]).click();
    await wait();
    expect(choice(turn.wrong![0]).getAttribute('aria-pressed')).toBe('true');
    expect(voice.spoken().slice(before)).toEqual([turn.wrong![0]]);
    expect(validate().disabled).toBe(false);
    choice(turn.en).click();
    expect(choice(turn.en).getAttribute('aria-pressed')).toBe('true');
    expect(choice(turn.wrong![0]).getAttribute('aria-pressed')).toBe('false');
  });

  it('la bonne réplique s’ajoute comme bulle à droite avec sa traduction, puis l’autre personne répond', async () => {
    await open(D1.id);
    await reply(D1.turns[1].en);
    expect(bubbles()).toHaveLength(2);
    const mine = bubbles()[1];
    expect(mine.dataset.qui).toBe('moi');
    expect(mine.querySelector('.bulle-en')!.textContent).toBe(D1.turns[1].en);
    expect(mine.querySelector('.bulle-fr')!.textContent).toBe(fr(D1.turns[1].fr));
    expect(choices()).toHaveLength(0);

    await wait(NEXT_TURN_DELAY);
    expect(bubbles()).toHaveLength(3);
    expect(bubbles()[2].dataset.qui).toBe('autre');
    expect(voice.spoken().at(-1)).toBe(D1.turns[2].en);
    expect(choices().map((c) => c.textContent).sort()).toEqual([D1.turns[3].en, ...D1.turns[3].wrong!].sort());
  });

  it('une mauvaise réplique : un mot neutre, elle reste à sa place mais éteinte, elle réessaie', async () => {
    const app = await open(D1.id);
    const turn = D1.turns[1];
    await reply(turn.wrong![1]);
    const message = root.querySelector('.conversation-message')!;
    expect(message.textContent).toBe(T.dialogue.notQuite);
    expect(message.closest('[aria-live]')).not.toBeNull();
    expect(choices()).toHaveLength(3);
    expect(choice(turn.wrong![1]).disabled).toBe(true);
    expect(choice(turn.wrong![1]).getAttribute('aria-pressed')).toBe('false');
    expect(choices().filter((c) => !c.disabled)).toHaveLength(2);
    expect(validate().disabled).toBe(true);
    expect(bubbles()).toHaveLength(1);

    // L'autre mauvaise, puis la seule qui reste : c'est encore son appui qui répond.
    await reply(turn.wrong![0]);
    expect(choices().filter((c) => !c.disabled).map((c) => c.textContent)).toEqual([turn.en]);
    expect(validate().disabled).toBe(true);
    expect(bubbles()).toHaveLength(1);
    await reply(turn.en);
    expect(bubbles()).toHaveLength(2);
    // Aucun compte des essais, nulle part.
    expect(root.textContent).not.toMatch(/\d/);
    expect(app.progress.dialoguesDone).toEqual([]);
  });

  it('le message neutre disparaît quand elle choisit une autre réplique', async () => {
    await open(D1.id);
    await reply(D1.turns[1].wrong![0]);
    choice(D1.turns[1].en).click();
    expect(root.querySelector('.conversation-message')).toBeNull();
  });

  it('déroulé complet : bravo, toute la conversation reste lisible, enregistrée avant « Terminer »', async () => {
    const app = await open(D1.id);
    await playRight(D1);
    expect(bubbles()).toHaveLength(D1.turns.length);
    expect(bubbles().map((b) => b.dataset.qui)).toEqual(D1.turns.map((t) => (t.who === 'you' ? 'moi' : 'autre')));
    expect(bubbles().map((b) => b.querySelector('.bulle-en')!.textContent)).toEqual(D1.turns.map((t) => t.en));
    const end = root.querySelector('.conversation-fin')!;
    expect(T.dialogue.cheers).toContain(end.querySelector('.bravo')!.textContent);
    expect(choices()).toHaveLength(0);
    expect((await loadProgress(store)).dialoguesDone).toEqual([D1.id]);
    expect(app.progress.dialoguesDone).toEqual([D1.id]);

    const stops = voice.calls.filter((c) => c.method === 'stop').length;
    button(T.dialogue.finish).click();
    await wait();
    expect(onHome()).toBe(true);
    expect(voice.calls.filter((c) => c.method === 'stop').length).toBe(stops + 1);
    expect((await loadProgress(store)).dialoguesDone).toEqual([D1.id]);
  });

  it('enregistrement : rien d’autre ne change dans la progression', async () => {
    const lessons = allLessons();
    const p = seen(emptyProgress());
    p.lessonsDone = [lessons[0].id];
    for (const it of lessons[0].items) p.items[it.id] = { level: 2, due: '2026-12-05', known: false };
    p.daysVisited = ['2026-11-30'];
    await open(D1.id, p);
    await playRight(D1);
    expect(await loadProgress(store)).toEqual({ ...p, dialoguesDone: [D1.id] });
  });

  it('rejouer une conversation déjà faite : elle y reste, sans doublon, et rien d’autre ne change', async () => {
    const p = { ...seen(), dialoguesDone: ['t2-d1', D1.id] };
    await open(D1.id, p);
    await playRight(D1);
    expect(await loadProgress(store)).toEqual(p);
  });

  it('chaque conversation du programme se joue jusqu’au bout', async () => {
    for (const dialogue of DIALOGUES) {
      document.body.innerHTML = '<div id="app"></div>';
      root = document.getElementById('app')!;
      store = memoryStore();
      await open(dialogue.id);
      await playRight(dialogue);
      expect(bubbles(), dialogue.id).toHaveLength(dialogue.turns.length);
      expect(root.querySelector('.conversation-fin'), dialogue.id).not.toBeNull();
      expect((await loadProgress(store)).dialoguesDone, dialogue.id).toEqual([dialogue.id]);
    }
  });

  it('la croix avant la fin : rien d’enregistré, la voix coupée, l’accueil', async () => {
    const app = await open(D1.id);
    await reply(D1.turns[1].en);
    button(T.dialogue.close).click();
    await wait();
    expect(onHome()).toBe(true);
    expect(voice.calls.at(-1)).toEqual({ method: 'stop' });
    expect(app.progress.dialoguesDone).toEqual([]);
    expect((await loadProgress(store)).dialoguesDone).toEqual([]);
    // La réplique suivante, prévue avant de partir, ne vient jamais.
    const spoken = voice.spoken().length;
    await wait(NEXT_TURN_DELAY * 3);
    expect(voice.spoken().length).toBe(spoken);
    expect(onHome()).toBe(true);
  });

  it('le retour du téléphone fait comme la croix', async () => {
    const app = await open(D1.id);
    app.back();
    await wait();
    expect(onHome()).toBe(true);
    expect(voice.calls.at(-1)).toEqual({ method: 'stop' });
    expect((await loadProgress(store)).dialoguesDone).toEqual([]);
  });

  it('partir par la croix juste après la fin : la conversation reste comptée', async () => {
    await open(D1.id);
    await playRight(D1);
    button(T.dialogue.close).click();
    await wait();
    expect(onHome()).toBe(true);
    expect((await loadProgress(store)).dialoguesDone).toEqual([D1.id]);
  });

  it('un double appui sur « Valider » compte une fois', async () => {
    await open(D1.id);
    choice(D1.turns[1].en).click();
    const v = validate();
    v.click();
    v.click();
    await wait(NEXT_TURN_DELAY);
    expect(bubbles().map((b) => b.dataset.qui)).toEqual(['autre', 'moi', 'autre']);

    // Une mauvaise réplique validée deux fois : un seul message, rien d'autre.
    choice(D1.turns[3].wrong![0]).click();
    const v2 = validate();
    v2.click();
    v2.click();
    expect(root.querySelectorAll('.conversation-message')).toHaveLength(1);
    expect(choices().filter((c) => c.disabled)).toHaveLength(1);
  });

  it('une réplique touchée pendant que la suite arrive est ignorée', async () => {
    await open(D1.id);
    const old = choices();
    choice(D1.turns[1].en).click();
    validate().click();
    const spoken = voice.spoken().length;
    for (const c of old) c.click();
    await wait();
    expect(voice.spoken().length).toBe(spoken);
    expect(bubbles()).toHaveLength(2);
    await wait(NEXT_TURN_DELAY);
    expect(bubbles()).toHaveLength(3);
    expect(validate().disabled).toBe(true);
  });

  it('la page défile pour montrer les réplique à choisir (et marche sans scrollIntoView)', async () => {
    const calls: { cls: string; arg: unknown }[] = [];
    Element.prototype.scrollIntoView = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
      calls.push({ cls: (this as HTMLElement).className, arg });
    };
    await open(D1.id);
    expect(calls).toContainEqual({ cls: 'conversation-choix', arg: { block: 'nearest' } });

    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: undefined });
    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
    await open(D1.id);
    await playRight(D1);
    expect(root.querySelector('.conversation-fin')).not.toBeNull();
  });
});

describe('petite conversation : présentation « Nouveau jeu »', () => {
  it('la première fois : la présentation, enregistrée tout de suite, puis la conversation', async () => {
    await open(D1.id, emptyProgress());
    const intro = root.querySelector<HTMLElement>('[data-intro="dialogue"]')!;
    expect(intro).not.toBeNull();
    expect(intro.textContent).toContain(T.intro.games.dialogue.name);
    expect(bubbles()).toHaveLength(0);
    expect(voice.spoken()).toEqual([]);
    // La croix reste là.
    expect(root.querySelector('.conversation-haut button.fermer')).not.toBeNull();

    button(T.intro.ok).click();
    await wait();
    expect((await loadProgress(store)).seenIntros).toEqual(['dialogue']);
    expect(root.querySelector('[data-intro]')).toBeNull();
    expect(bubbles()).toHaveLength(1);
    expect(voice.spoken()).toEqual([D1.turns[0].en]);
  });

  it('la fois suivante, plus de présentation', async () => {
    await open(D1.id, emptyProgress());
    button(T.intro.ok).click();
    await wait();
    button(T.dialogue.close).click();
    await wait();
    const app = await start();
    app.go({ name: 'dialogue', id: 't2-d1' });
    await wait();
    expect(root.querySelector('[data-intro]')).toBeNull();
    expect(bubbles()).toHaveLength(1);
  });

  it('la croix pendant la présentation : rien d’enregistré', async () => {
    await open(D1.id, emptyProgress());
    button(T.dialogue.close).click();
    await wait();
    expect(onHome()).toBe(true);
    expect(await loadProgress(store)).toEqual(emptyProgress());
  });

  it('un double appui sur « J’ai compris » compte une fois', async () => {
    await open(D1.id, emptyProgress());
    const ok = button(T.intro.ok);
    ok.click();
    ok.click();
    await wait();
    expect(bubbles()).toHaveLength(1);
    expect((await loadProgress(store)).seenIntros).toEqual(['dialogue']);
  });
});

describe('écran de fin : une petite conversation', () => {
  const lessons = allLessons();
  const byId = (id: string): Lesson => lessons.find((l) => l.id === id)!;

  /** Les leçons données faites (leurs éléments vus). */
  function withLessons(done: Lesson[], p: Progress = seen()): Progress {
    const out = { ...p, items: { ...p.items }, lessonsDone: [...p.lessonsDone] };
    for (const l of done) {
      out.lessonsDone.push(l.id);
      for (const it of l.items) out.items[it.id] = { level: 1, due: '2026-12-10', known: false };
    }
    return out;
  }

  /** Mène une séance de leçon au bout, avec les vraies minuteries (les cartes Dire attendent la voix). */
  async function playLesson(app: App, lessonId: string): Promise<void> {
    vi.useRealTimers();
    app.go({ name: 'session', plan: planLesson(app.progress, lessonId, app.rng) });
    await playSessionToEnd(root);
  }

  const offer = (): HTMLElement | null => root.querySelector('.conversation-offre');

  it('la leçon 3 du thème vient d’être faite : la carte « Une petite conversation » au-dessus des autres boutons', async () => {
    voice = fakeVoice({ listening: false });
    const app = await start(withLessons([byId('t1-l1'), byId('t1-l2')]));
    await playLesson(app, 't1-l3');
    expect(root.querySelector('.ecran.fin')).not.toBeNull();
    const card = offer()!;
    expect(card).not.toBeNull();
    expect(card.textContent).toContain(T.done.dialogue);
    expect(card.textContent).toContain(fr(D1.place));
    expect(card.textContent).toContain(fr(D1.title));
    const play = [...card.querySelectorAll('button')].find((b) => b.textContent?.trim() === T.done.play)!;
    // Au-dessus de « Continuer » et de « C'est bon pour aujourd'hui », qui restent.
    const all = buttons();
    expect(all.indexOf(play)).toBeLessThan(all.indexOf(button(T.done.continue)));
    expect(all.indexOf(play)).toBeLessThan(all.indexOf(button(T.done.stop)));
    play.click();
    expect(root.querySelector<HTMLElement>('main')!.dataset.conversation).toBe(D1.id);
  }, 30_000);

  it('rien quand la conversation est déjà faite', async () => {
    voice = fakeVoice({ listening: false });
    const app = await start({ ...withLessons([byId('t1-l1'), byId('t1-l2')]), dialoguesDone: [D1.id] });
    await playLesson(app, 't1-l3');
    expect(root.querySelector('.ecran.fin')).not.toBeNull();
    expect(offer()).toBeNull();
  }, 30_000);

  it('rien après une leçon qui n’ouvre pas de conversation', async () => {
    voice = fakeVoice({ listening: false });
    const app = await start(withLessons([byId('t1-l1')]));
    await playLesson(app, 't1-l2');
    expect(root.querySelector('.ecran.fin')).not.toBeNull();
    expect(offer()).toBeNull();
  }, 30_000);

  it('rien quand une leçon déjà faite est refaite', async () => {
    voice = fakeVoice({ listening: false });
    const app = await start(withLessons([byId('t1-l1'), byId('t1-l2'), byId('t1-l3')]));
    await playLesson(app, 't1-l3');
    expect(root.querySelector('.ecran.fin')).not.toBeNull();
    expect(offer()).toBeNull();
  }, 30_000);

  it('une séance du jour qui finit la leçon 5 propose sa conversation', async () => {
    const p = withLessons(lessons.slice(0, 4));
    const fifth = byId('t1-l5');
    const [last, ...rest] = [...fifth.items].reverse();
    for (const it of rest) p.items[it.id] = { level: 1, due: '2026-12-10', known: false };
    const app = await start(p);
    // L'écran de fin reçoit la progression d'après la séance et les éléments découverts pendant celle-ci.
    await app.save({ ...app.progress, lessonsDone: [...app.progress.lessonsDone, fifth.id], items: { ...app.progress.items, [last.id]: { level: 1, due: '2026-12-02', known: false } } });
    const plan: SessionPlan = { kind: 'daily', scored: true, lessonId: fifth.id, cards: [{ type: 'discover', item: last, choices: [] }] };
    app.go({ name: 'done', plan, newItems: [last] });
    expect(offer()!.textContent).toContain(fr(findDialogue('t1-d2')!.title));
  });

  it('une séance sans mot nouveau ne propose rien, même si une conversation attend', async () => {
    const app = await start(withLessons(lessons.slice(0, 3)));
    const hello = findItem('t1-l1-hello') as Item;
    const plan: SessionPlan = { kind: 'daily', scored: true, lessonId: null, cards: [{ type: 'recognize', item: hello, choices: [] }] };
    app.go({ name: 'done', plan, newItems: [] });
    expect(root.querySelector('.ecran.fin')).not.toBeNull();
    expect(offer()).toBeNull();
  });
});

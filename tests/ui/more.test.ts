import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { allLessons, THEMES } from '../../src/content';
import type { Lesson } from '../../src/content/types';
import { DIALOGUES, conversationsAfter } from '../../src/content/dialogues';
import type { Dialogue } from '../../src/content/dialogues/types';

/** Les douze petites conversations (leçons 3 et 5), les seules que le parcours montre pour l'instant. */
const CONVERSATIONS = DIALOGUES.filter((d) => conversationsAfter(d.afterLesson).includes(d));
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { flush, playSessionToEnd } from '../helpers/play';
import { seeded } from '../helpers/rng';
import { fr } from '../../src/ui/dom';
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
  voice = fakeVoice({ listening: false });
  store = memoryStore();
});

const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

afterEach(() => {
  vi.restoreAllMocks();
  if (originalScrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
  else delete (Element.prototype as unknown as Record<string, unknown>).scrollIntoView;
});

const lessons = allLessons();

/** Une progression où les leçons données sont faites (leurs éléments vus au niveau donné). */
function doneProgress(done: Lesson[], level: 1 | 2 | 3 = 1): Progress {
  const p = emptyProgress();
  p.lessonsDone = done.map((l) => l.id);
  for (const l of done) for (const it of l.items) p.items[it.id] = { level, due: '2026-12-10', known: false, misses: 0, last: null };
  return p;
}

async function open(p?: Progress): Promise<App> {
  if (p) await saveProgress(store, p);
  const app = await startApp(root, { voice, store, rng: seeded(1), now });
  app.go({ name: 'more' });
  await flush();
  return app;
}

function row(lesson: Lesson): HTMLElement {
  const r = root.querySelector<HTMLElement>(`[data-lecon="${lesson.id}"]`);
  if (!r) throw new Error(`pas de ligne pour ${lesson.id}`);
  return r;
}

function rowButtons(lesson: Lesson): string[] {
  return [...row(lesson).querySelectorAll('button')].map((b) => (b.textContent ?? '').trim());
}

function findButton(text: string): HTMLButtonElement {
  const b = [...root.querySelectorAll('button')].find((x) => (x.textContent ?? '').trim() === text);
  if (!b) throw new Error(`pas de bouton « ${text} »`);
  return b;
}

describe('Parcours : dessin et barre d’onglets', () => {
  const badge = (l: Lesson) => row(l).querySelector<HTMLElement>('.lecon-pastille')!;

  it('titre « Parcours », barre d’onglets avec Parcours marqué, place réservée', async () => {
    await open();
    expect(root.querySelector('h1')!.textContent).toBe('Parcours');
    expect(T.more.title).toBe(T.tabs.more);
    const nav = root.querySelector('nav.onglets')!;
    expect(nav.querySelector('[aria-current="page"]')!.textContent).toBe(T.tabs.more);
    expect(root.querySelector('main')!.classList.contains('avec-onglets')).toBe(true);
  });

  it('les onglets mènent aux autres écrans', async () => {
    await open();
    [...root.querySelectorAll<HTMLButtonElement>('nav.onglets button')].find((b) => b.textContent === T.tabs.words)!.click();
    expect(root.querySelector('h1')!.textContent).toBe(T.words.title);
  });

  it('chaque leçon a une pastille ronde avec son rang dans tout le programme (1 à 30)', async () => {
    await open();
    expect(lessons.length).toBe(30);
    lessons.forEach((l, i) => expect(badge(l).textContent, l.id).toBe(String(i + 1)));
  });

  it('faite : coche dans la pastille, mot « Faite » et « Refaire » ; le rang ne remplace pas la coche', async () => {
    await open(doneProgress([lessons[0], lessons[1]]));
    for (const l of [lessons[0], lessons[1]]) {
      expect(badge(l).querySelector('svg')!.getAttribute('data-icone')).toBe('check');
      expect(row(l).querySelector('.lecon-etat')!.textContent).toBe(T.more.stateDone);
      expect(rowButtons(l)).toEqual([T.more.redo]);
    }
  });

  it('en cours : pastille d’accent, ligne mise en avant, mot « En cours » et bouton principal', async () => {
    await open(doneProgress([lessons[0]]));
    const r = row(lessons[1]);
    expect(r.classList.contains('lecon-en-cours')).toBe(true);
    expect(badge(lessons[1]).textContent).toBe('2');
    expect(badge(lessons[1]).querySelector('svg')).toBeNull();
    expect(r.querySelector('.lecon-etat')!.textContent).toBe(T.more.stateCurrent);
    expect(r.querySelector('button')!.classList.contains('bouton-principal')).toBe(true);
  });

  it('à venir : pastille douce, mot « Bientôt », aucun bouton ; chaque état se lit sans la couleur', async () => {
    await open(doneProgress([lessons[0]]));
    const r = row(lessons[5]);
    expect(r.classList.contains('lecon-a-venir')).toBe(true);
    expect(r.querySelector('.lecon-etat')!.textContent).toBe(T.more.soon);
    expect(r.querySelector('button')).toBeNull();
    const states = [lessons[0], lessons[1], lessons[5]].map((l) => row(l).querySelector('.lecon-etat')!.textContent);
    expect(new Set(states).size).toBe(3);
  });

  it('la pastille est décorative pour le lecteur d’écran', async () => {
    await open();
    expect(badge(lessons[0]).getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Parcours : les petites conversations', () => {
  const convRow = (id: string): HTMLElement => {
    const r = root.querySelector<HTMLElement>(`[data-conversation="${id}"]`);
    if (!r) throw new Error(`pas de ligne pour la conversation ${id}`);
    return r;
  };
  const convButtons = (id: string): string[] =>
    [...convRow(id).querySelectorAll('button')].map((b) => (b.textContent ?? '').trim());

  it('une ligne juste après la leçon 3 et la leçon 5 de chaque thème, douze en tout', async () => {
    await open();
    expect(CONVERSATIONS).toHaveLength(12);
    expect(root.querySelectorAll('[data-conversation]')).toHaveLength(CONVERSATIONS.length);
    for (const d of CONVERSATIONS) {
      const theme = THEMES.find((t) => t.id === d.themeId)!;
      const rank = theme.lessons.findIndex((l) => l.id === d.afterLesson);
      expect(rank === 2 || rank === 4, d.id).toBe(true);
      expect(row(theme.lessons[rank]).nextElementSibling).toBe(convRow(d.id));
      const r = convRow(d.id);
      expect(r.querySelector('.conversation-mot')!.textContent).toBe(T.more.conversation);
      expect(r.querySelector('.lecon-titre')!.textContent).toBe(fr(d.title));
      expect(r.querySelector('.lecon-pastille svg')!.getAttribute('data-icone')).toBe('bubble');
    }
  });

  /** La conversation qu'ouvre la leçon de rang `index` dans tout le programme (il doit y en avoir une). */
  const openedBy = (index: number): Dialogue => {
    const found = CONVERSATIONS.filter((d) => d.afterLesson === lessons[index].id);
    expect(found, lessons[index].id).toHaveLength(1);
    return found[0];
  };

  it('« Bientôt », sans bouton, tant que sa leçon n’est pas faite ; « Jouer » sinon', async () => {
    const done = lessons.slice(0, 8);
    await open(doneProgress(done));
    for (const d of CONVERSATIONS) {
      const available = done.some((l) => l.id === d.afterLesson);
      expect(convRow(d.id).dataset.etat, d.id).toBe(available ? 'ouverte' : 'a-venir');
      if (available) {
        expect(convRow(d.id).querySelector('.lecon-etat'), d.id).toBeNull();
        expect(convButtons(d.id), d.id).toEqual([T.more.play]);
      } else {
        expect(convRow(d.id).querySelector('.lecon-etat')!.textContent, d.id).toBe(T.more.soon);
        expect(convButtons(d.id), d.id).toEqual([]);
      }
    }
    // Le premier thème entier et trois leçons du deuxième : trois conversations ouvertes.
    expect(root.querySelectorAll('[data-conversation][data-etat="ouverte"]')).toHaveLength(3);
  });

  it('« Jouer » quand sa leçon est faite ; le bouton ouvre la conversation', async () => {
    await open(doneProgress(lessons.slice(0, 3)));
    const first = openedBy(2);
    expect(convRow(first.id).dataset.etat).toBe('ouverte');
    expect(convButtons(first.id)).toEqual([T.more.play]);
    expect(convRow(first.id).querySelector('button')!.classList.contains('bouton-secondaire')).toBe(true);
    expect(convRow(first.id).textContent).not.toContain(T.more.soon);
    expect(convButtons(openedBy(4).id)).toEqual([]);
    findButton(T.more.play).click();
    expect(root.querySelector<HTMLElement>('main')!.dataset.conversation).toBe(first.id);
  });

  it('faite : une coche, « Faite » et « Rejouer »', async () => {
    const played = openedBy(2);
    const p = doneProgress(lessons.slice(0, 5));
    p.dialoguesDone = [played.id];
    await open(p);
    const r = convRow(played.id);
    expect(r.dataset.etat).toBe('faite');
    expect(r.querySelector('.lecon-etat')!.textContent).toBe(T.more.stateDone);
    expect(r.querySelector('.lecon-etat svg')!.getAttribute('data-icone')).toBe('check');
    expect(convButtons(played.id)).toEqual([T.more.replay]);
    expect(convButtons(openedBy(4).id)).toEqual([T.more.play]);
    findButton(T.more.replay).click();
    expect(root.querySelector<HTMLElement>('main')!.dataset.conversation).toBe(played.id);
  });

  it('les trois états se lisent sans la couleur', async () => {
    const p = doneProgress(lessons.slice(0, 5));
    p.dialoguesDone = [openedBy(2).id];
    await open(p);
    // Le titre mis à part : le mot d'état et le bouton suffisent à distinguer les trois.
    const states = [openedBy(2), openedBy(4), openedBy(7)].map((d) =>
      [...convRow(d.id).querySelectorAll('.lecon-etat, button')].map((x) => x.textContent).join('|'),
    );
    expect(states.every((s) => s !== '')).toBe(true);
    expect(new Set(states).size).toBe(3);
  });
});

describe('aller plus loin', () => {
  it('montre tous les thèmes et toutes leurs leçons, titres compris', async () => {
    await open();
    expect(THEMES.length).toBeGreaterThanOrEqual(2);
    for (const theme of THEMES) {
      expect(theme.lessons.length).toBeGreaterThanOrEqual(3);
      expect(root.textContent).toContain(fr(theme.title));
      for (const l of theme.lessons) expect(row(l).textContent).toContain(fr(l.title));
    }
    expect(root.querySelectorAll('[data-lecon]').length).toBe(lessons.length);
  });

  it('progression vide : seule la première leçon a un bouton « Faire cette leçon », les autres sont à venir', async () => {
    await open();
    expect(rowButtons(lessons[0])).toEqual([T.more.doIt]);
    expect(row(lessons[0]).dataset.etat).toBe('en-cours');
    expect([...root.querySelectorAll('button')].filter((b) => b.textContent === T.more.doIt).length).toBe(1);
    for (const l of lessons.slice(1)) {
      expect(rowButtons(l)).toEqual([]);
      expect(row(l).dataset.etat).toBe('a-venir');
      expect(row(l).textContent).toContain(T.more.soon);
    }
    // Les 4 onglets + la leçon en cours, rien d'autre.
    expect(root.querySelectorAll('button').length).toBe(5);
    expect(root.querySelectorAll('main button').length).toBe(1);
  });

  it('après la première leçon : elle a « Refaire » et la deuxième est en cours', async () => {
    await open(doneProgress([lessons[0]]));
    expect(rowButtons(lessons[0])).toEqual([T.more.redo]);
    expect(row(lessons[0]).dataset.etat).toBe('faite');
    expect(rowButtons(lessons[1])).toEqual([T.more.doIt]);
    expect(row(lessons[1]).dataset.etat).toBe('en-cours');
    expect(rowButtons(lessons[2])).toEqual([]);
    expect(row(lessons[2]).textContent).toContain(T.more.soon);
  });

  it("une leçon dont certains mots sont vus mais qui n'est ni faite ni en cours reste à venir, sans bouton", async () => {
    const p = emptyProgress();
    p.items[lessons[2].items[0].id] = { level: 1, due: '2026-12-10', known: false, misses: 0, last: null };
    await open(p);
    expect(rowButtons(lessons[2])).toEqual([]);
    expect(row(lessons[2]).dataset.etat).toBe('a-venir');
    expect(rowButtons(lessons[0])).toEqual([T.more.doIt]);
  });

  it('chaque thème dit combien de ses leçons sont faites, avec le bon singulier', async () => {
    const first = THEMES[0];
    await open(doneProgress(first.lessons.slice(0, 1)));
    const counts = [...root.querySelectorAll('[data-theme]')].map((s) => s.querySelector('.aide')!.textContent);
    expect(counts[0]).toBe(T.more.count(1, first.lessons.length));
    expect(counts[0]).toMatch(/^1 leçon sur \d+$/);
    expect(counts[1]).toBe(T.more.count(0, THEMES[1].lessons.length));
    expect(counts[1]).toMatch(/^0 leçon sur \d+$/);
    expect(T.more.count(2, 5)).toBe('2 leçons sur 5');
  });

  it('« Faire cette leçon » ouvre une séance de leçon notée, qui marque la leçon faite', async () => {
    const app = await open();
    findButton(T.more.doIt).click();
    await flush();
    expect(root.querySelector('[data-carte]')).not.toBeNull();
    await playSessionToEnd(root);
    const saved = await loadProgress(store);
    expect(saved.lessonsDone).toEqual([lessons[0].id]);
    for (const it of lessons[0].items) expect(saved.items[it.id].level).toBeGreaterThanOrEqual(1);
    expect(app.progress).toEqual(saved);
  });

  it('« Refaire » ouvre une séance non notée : les niveaux ne bougent pas', async () => {
    const p = doneProgress([lessons[0]], 3);
    await open(p);
    findButton(T.more.redo).click();
    await flush();
    expect(root.querySelector('[data-carte]')).not.toBeNull();
    await playSessionToEnd(root);
    const saved = await loadProgress(store);
    for (const it of lessons[0].items) expect(saved.items[it.id].level).toBe(3);
    expect(saved.lessonsDone).toEqual([lessons[0].id]);
  });

  it('enchaîner trois leçons le même jour par « Continuer » fonctionne, sans limite', async () => {
    const app = await open();
    findButton(T.more.doIt).click();
    await flush();
    await playSessionToEnd(root);
    for (let n = 1; n < 3; n++) {
      expect(root.querySelector('.ecran.fin')).not.toBeNull();
      findButton(T.done.continue).click();
      await flush();
      await playSessionToEnd(root);
    }
    const saved = await loadProgress(store);
    expect(saved.lessonsDone).toEqual(lessons.slice(0, 3).map((l) => l.id));
    expect(saved.daysVisited).toEqual([TODAY]);
    expect(app.progress.lessonsDone.length).toBe(3);
    // Rien ne freine : l'écran de fin propose toujours de continuer.
    expect(findButton(T.done.continue)).toBeTruthy();
    // Et l'écran « Parcours » montre maintenant trois leçons à refaire.
    app.go({ name: 'more' });
    expect(lessons.slice(0, 3).every((l) => rowButtons(l)[0] === T.more.redo)).toBe(true);
    expect(rowButtons(lessons[3])).toEqual([T.more.doIt]);
  }, 60_000);

  it('programme fini : félicitations en tête, toutes les leçons en « Refaire », rien à venir', async () => {
    await open(doneProgress(lessons));
    expect(root.querySelector('.bravo')!.textContent).toBe(T.more.programDone);
    const main = root.querySelector('main')!;
    const order = [...main.children].map((c) => c.className);
    expect(order.indexOf('bravo')).toBeLessThan(order.findIndex((c) => c.includes('carte')));
    for (const l of lessons) expect(rowButtons(l)).toEqual([T.more.redo]);
    expect(root.textContent).not.toContain(T.more.soon);
  });

  it("n'affiche aucune félicitation tant que le programme n'est pas fini", async () => {
    await open(doneProgress([lessons[0]]));
    expect(root.querySelector('.bravo')).toBeNull();
  });

  it("s'ouvre défilé sur la leçon en cours, et reste en haut quand il n'y en a pas", async () => {
    const calls: { id: string | undefined; arg: unknown }[] = [];
    Element.prototype.scrollIntoView = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
      calls.push({ id: (this as HTMLElement).dataset.lecon, arg });
    };
    await open(doneProgress([lessons[0]]));
    expect(calls).toEqual([{ id: lessons[1].id, arg: { block: 'center' } }]);

    calls.length = 0;
    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
    await open(doneProgress(lessons));
    expect(calls).toEqual([]);
  });

  it("fonctionne quand le navigateur n'a pas scrollIntoView", async () => {
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: undefined });
    await expect(open()).resolves.toBeTruthy();
    expect(root.querySelector('[data-lecon]')).not.toBeNull();
  });

  it('le retour du téléphone ramène à l’accueil, et il n’y a plus de bouton « Retour »', async () => {
    const app = await open();
    expect([...root.querySelectorAll('button')].some((b) => b.textContent === T.common.back)).toBe(false);
    app.back();
    expect(root.querySelector('.ecran.accueil')).not.toBeNull();
  });

  it("n'affiche ni niveau, ni score, ni pourcentage", async () => {
    await open(doneProgress([lessons[0]], 3));
    expect(root.textContent).not.toMatch(/%|niveau|score|\d{4}-\d{2}-\d{2}/i);
  });
});

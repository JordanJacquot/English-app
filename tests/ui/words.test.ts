import { beforeEach, describe, expect, it } from 'vitest';
import { allLessons, THEMES } from '../../src/content';
import { emptyProgress, saveProgress, type Progress } from '../../src/core/progress';
import { startApp, type App } from '../../src/ui/app';
import { fr } from '../../src/ui/dom';
import { T } from '../../src/ui/texts';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore } from '../helpers/memory-store';
import { flush } from '../helpers/play';
import { seeded } from '../helpers/rng';

const now = () => new Date(2026, 11, 1, 10, 0, 0);

let root: HTMLElement;
let voice: FakeVoice;

beforeEach(() => {
  document.documentElement.className = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  voice = fakeVoice({ listening: false });
});

async function open(p?: Progress): Promise<App> {
  const store = memoryStore();
  if (p) await saveProgress(store, p);
  const app = await startApp(root, { voice, store, rng: seeded(1), now });
  app.go({ name: 'words' });
  await flush();
  return app;
}

/** Deux leçons voisines du programme : 3 éléments de la première, 2 de la seconde (ajoutés dans le désordre). */
function fiveSeen() {
  const [a, b] = allLessons();
  const first = a.items.slice(0, 3);
  const second = b.items.slice(0, 2);
  const p = emptyProgress();
  for (const it of [...second, ...first].reverse()) p.items[it.id] = { level: 3, due: '2026-12-20', known: true, misses: 0, last: null };
  return { p, a, b, first, second };
}

describe('Mes mots', () => {
  it('liste vide : une phrase chaleureuse et un gros bouton qui lance la séance du jour', async () => {
    await open();
    expect(root.textContent).toContain(T.words.empty);
    expect(root.querySelector('.nouveaute')).toBeNull();
    const main = root.querySelector<HTMLButtonElement>('.bouton-principal')!;
    expect(main.textContent).toContain(T.home.start);
    main.click();
    expect(root.querySelector('[data-carte]')).not.toBeNull();
  });

  it('affiche les éléments vus dans l\'ordre du programme, sous leur thème et leur leçon', async () => {
    const { p, a, first, second } = fiveSeen();
    await open(p);
    const lines = [...root.querySelectorAll('.nouveaute')];
    const expected = [...first, ...second];
    expect(lines.map((l) => l.querySelector('.nouveaute-en')!.textContent)).toEqual(expected.map((i) => i.en));
    expect(lines.map((l) => l.querySelector('.aide')!.textContent)).toEqual(expected.map((i) => fr(i.fr)));

    const theme = THEMES.find((t) => t.lessons.some((l) => l.id === a.id))!;
    const section = root.querySelector(`[data-theme="${theme.id}"]`)!;
    expect(section.querySelector('h2')!.textContent).toBe(fr(theme.title));
    const titles = [...root.querySelectorAll('h3')].map((h) => h.textContent);
    const lessonTitles = [...new Set(expected.map((i) => allLessons().find((l) => l.items.includes(i))!.title))];
    expect(titles).toEqual(lessonTitles.map(fr));
  });

  it('ne montre que les thèmes et leçons qui ont un élément vu, sans niveau ni note', async () => {
    const { p, first, second } = fiveSeen();
    await open(p);
    const seenThemes = new Set(
      THEMES.filter((t) => t.lessons.some((l) => l.items.some((i) => i.id in p.items))).map((t) => t.id),
    );
    expect([...root.querySelectorAll('section[data-theme]')].map((s) => (s as HTMLElement).dataset.theme)).toEqual(
      THEMES.filter((t) => seenThemes.has(t.id)).map((t) => t.id),
    );
    expect(root.querySelectorAll('.nouveaute')).toHaveLength(first.length + second.length);
    expect(root.querySelector('.bouton-principal')).toBeNull();
    expect(root.textContent).not.toContain(T.words.empty);
    expect(root.textContent).toContain(T.home.learned(first.length + second.length));
    expect(root.querySelector('input, select')).toBeNull();
  });

  it('un appui sur écouter dit l\'anglais, à la vitesse réglée', async () => {
    const { p, first } = fiveSeen();
    p.settings.slowVoice = true;
    await open(p);
    const line = root.querySelectorAll('.nouveaute')[1];
    const listen = line.querySelector<HTMLButtonElement>('button')!;
    expect(listen.getAttribute('aria-label')).toBe(T.words.listenTo(first[1].en));
    listen.click();
    expect(voice.calls.filter((c) => c.method === 'speak')).toEqual([
      { method: 'speak', text: first[1].en, slow: true },
    ]);
  });

  it('le retour du téléphone arrête la voix et ramène à l\'accueil ; plus de bouton « Retour »', async () => {
    const { p } = fiveSeen();
    const app = await open(p);
    expect([...root.querySelectorAll('button')].some((b) => b.textContent === T.common.back)).toBe(false);
    voice.calls.length = 0;
    app.back();
    expect(voice.calls.some((c) => c.method === 'stop')).toBe(true);
    expect(root.textContent).toContain(T.home.hello);
  });

  it('un appui sur un onglet arrête la voix et change d\'écran', async () => {
    const { p } = fiveSeen();
    await open(p);
    voice.calls.length = 0;
    [...root.querySelectorAll<HTMLButtonElement>('nav.onglets button')].find((b) => b.textContent === T.tabs.home)!.click();
    expect(voice.calls.some((c) => c.method === 'stop')).toBe(true);
    expect(root.textContent).toContain(T.home.hello);
  });

  it('barre d\'onglets avec Mes mots marqué, place réservée, titres de thème et de leçon', async () => {
    const { p, a } = fiveSeen();
    await open(p);
    const nav = root.querySelector('nav.onglets')!;
    expect(nav.querySelector('[aria-current="page"]')!.textContent).toBe(T.tabs.words);
    expect(root.querySelector('main')!.classList.contains('avec-onglets')).toBe(true);
    expect(root.querySelector('main > .aide')!.textContent).toBe(T.home.learned(5));
    expect(root.querySelector('section h2.sous-titre')).not.toBeNull();
    expect(root.querySelector('section h3')!.textContent).toBe(fr(a.title));
  });

  it('liste vide : barre d\'onglets aussi, et pas de bouton « Retour »', async () => {
    await open();
    expect(root.querySelector('nav.onglets [aria-current="page"]')!.textContent).toBe(T.tabs.words);
    expect([...root.querySelectorAll('button')].some((b) => b.textContent === T.common.back)).toBe(false);
  });
});

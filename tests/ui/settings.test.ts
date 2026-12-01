import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { startApp, type App } from '../../src/ui/app';
import { T } from '../../src/ui/texts';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { flush } from '../helpers/play';
import { seeded } from '../helpers/rng';

const now = () => new Date(2026, 11, 1, 10, 0, 0);

let root: HTMLElement;
let voice: FakeVoice;
let store: MemoryStore;

beforeEach(() => {
  document.documentElement.className = '';
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  voice = fakeVoice({ listening: false });
  store = memoryStore();
});

async function open(p?: Progress): Promise<App> {
  if (p) await saveProgress(store, p);
  const app = await startApp(root, { voice, store, rng: seeded(1), now });
  app.go({ name: 'settings' });
  await flush();
  return app;
}

const html = () => document.documentElement.classList;

function appearance(): HTMLElement {
  return root.querySelector<HTMLElement>('[data-reglage="theme"]')!;
}

function choice(text: string): HTMLButtonElement {
  const b = [...appearance().querySelectorAll('button')].find((x) => x.textContent === text);
  if (!b) throw new Error(`pas de choix « ${text} »`);
  return b;
}

describe('Réglages : dessin et barre d’onglets', () => {
  it('barre d’onglets avec Réglages marqué, place réservée, plus de bouton « Retour »', async () => {
    await open();
    expect(root.querySelector('nav.onglets [aria-current="page"]')!.textContent).toBe(T.tabs.settings);
    expect(root.querySelector('main')!.classList.contains('avec-onglets')).toBe(true);
    expect([...root.querySelectorAll('button')].some((b) => b.textContent === T.common.back)).toBe(false);
  });

  it('le retour du téléphone ramène à l’accueil', async () => {
    const app = await open();
    app.back();
    expect(root.querySelector('.ecran.accueil')).not.toBeNull();
  });

  it('les sections sont des cartes, dans l’ordre : Apparence, Taille du texte, Voix lente, Répéter au micro, son', async () => {
    await open();
    const sections = [...root.querySelectorAll<HTMLElement>('main > section')];
    expect(sections.map((s) => s.dataset.reglage)).toEqual(['theme', 'textSize', 'slowVoice', 'speakCards', 'sound']);
    for (const s of sections) expect(s.classList.contains('carte')).toBe(true);
    expect(sections[0].querySelector('h2')!.textContent).toBe(T.settings.appearance);
    expect(T.settings.appearance).toBe('Apparence');
  });
});

describe('Réglages : Apparence', () => {
  it('« Jour » et « Nuit », chacun avec son icône, le thème courant est marqué', async () => {
    await open();
    expect([...appearance().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Jour', 'Nuit']);
    expect(choice('Jour').querySelector('svg')!.getAttribute('data-icone')).toBe('sun');
    expect(choice('Nuit').querySelector('svg')!.getAttribute('data-icone')).toBe('moon');
    expect(choice('Jour').getAttribute('aria-pressed')).toBe('true');
    expect(choice('Nuit').getAttribute('aria-pressed')).toBe('false');
    expect(appearance().querySelector('[role="group"]')!.getAttribute('aria-label')).toBe(T.settings.appearance);
  });

  it('choisir « Nuit » applique le thème tout de suite, l’enregistre et marque le choix', async () => {
    const app = await open();
    choice('Nuit').click();
    await flush();
    expect(html().contains('theme-nuit')).toBe(true);
    expect(html().contains('theme-jour')).toBe(false);
    expect(app.progress.settings.theme).toBe('nuit');
    expect((await loadProgress(store)).settings.theme).toBe('nuit');
    expect(choice('Nuit').getAttribute('aria-pressed')).toBe('true');
    expect(choice('Jour').getAttribute('aria-pressed')).toBe('false');

    choice('Jour').click();
    await flush();
    expect(html().contains('theme-jour')).toBe(true);
    expect((await loadProgress(store)).settings.theme).toBe('jour');
    expect(choice('Jour').getAttribute('aria-pressed')).toBe('true');
  });

  it('un thème déjà enregistré en nuit est marqué à l’ouverture, et le reste ne change pas', async () => {
    const p = emptyProgress();
    p.settings.theme = 'nuit';
    p.settings.textSize = 'tres-grand';
    p.settings.slowVoice = true;
    const app = await open(p);
    expect(choice('Nuit').getAttribute('aria-pressed')).toBe('true');
    choice('Jour').click();
    await flush();
    expect(app.progress).toEqual({ ...p, settings: { ...p.settings, theme: 'jour' } });
    expect(html().contains('taille-tres-grand')).toBe(true);
  });

  it('l’accueil montre ensuite le bon bouton jour / nuit', async () => {
    const app = await open();
    choice('Nuit').click();
    await flush();
    app.go({ name: 'home' });
    expect(root.querySelector('.bouton-theme')!.getAttribute('aria-label')).toBe(T.home.toDay);
  });

  it('un enregistrement qui échoue est seulement noté, le thème reste appliqué', async () => {
    const app = await open();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const real = app.save.bind(app);
      app.save = async (p) => {
        await real(p);
        throw new Error('écriture');
      };
      choice('Nuit').click();
      await flush();
      expect(warn).toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
      expect(html().contains('theme-nuit')).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

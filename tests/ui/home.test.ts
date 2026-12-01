import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { seeded } from '../helpers/rng';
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
  vi.restoreAllMocks();
});

async function start(p?: Progress): Promise<App> {
  if (p) await saveProgress(store, p);
  return startApp(root, { voice, store, rng: seeded(1), now });
}

/** Laisse passer les promesses en attente (enregistrement, voix). */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

function buttons(): HTMLButtonElement[] {
  return [...root.querySelectorAll('button')];
}

function button(text: string): HTMLButtonElement {
  const found = buttons().filter((b) => (b.textContent ?? '').includes(text));
  if (found.length !== 1) {
    throw new Error(`${found.length} boutons contiennent « ${text} » : ${buttons().map((b) => b.textContent).join(' | ')}`);
  }
  return found[0];
}

function mainButton(): HTMLButtonElement {
  const b = root.querySelector<HTMLButtonElement>('.bouton-principal');
  if (!b) throw new Error('pas de gros bouton');
  return b;
}

describe('accueil', () => {
  it('progression vide : « Commencer », pas de compteurs, pas de bravo', async () => {
    await start();
    expect(mainButton().textContent).toContain('Commencer');
    expect(mainButton().textContent).not.toContain('Continuer');
    expect(root.textContent).not.toContain('Tu as appris');
    expect(root.textContent).not.toContain('Tu es venue');
    expect(root.textContent).not.toContain('Bravo');
  });

  it('séance du jour faite : « Continuer » et le message de bravo', async () => {
    await start({ ...emptyProgress(), lastDailyDone: TODAY });
    expect(mainButton().textContent).toContain('Continuer');
    expect(mainButton().textContent).not.toContain('Commencer');
    expect(root.textContent).toContain(T.home.doneToday);
  });

  it('séance faite un autre jour : de nouveau « Commencer »', async () => {
    await start({ ...emptyProgress(), lastDailyDone: '2026-11-30' });
    expect(mainButton().textContent).toContain('Commencer');
    expect(root.textContent).not.toContain('Bravo');
  });

  it('compteurs affichés, au singulier pour 1', async () => {
    await start({
      ...emptyProgress(),
      items: { 't1-l1-hello': { level: 1, due: '2026-12-02', known: false } },
      daysVisited: ['2026-11-28', '2026-11-30'],
    });
    expect(root.textContent).toContain('Tu as appris 1 mot');
    expect(root.textContent).not.toContain('1 mots');
    expect(root.textContent).toContain('Tu es venue 2 jours');
  });

  it.each([
    ['vide', emptyProgress()],
    ['faite', { ...emptyProgress(), lastDailyDone: TODAY }],
  ])('séance %s : un appui lance une séance du jour', async (_, p) => {
    const app = await start(p);
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    mainButton().click();
    expect(go).toHaveBeenCalledTimes(1);
    const screen = go.mock.calls[0][0];
    expect(screen.name).toBe('session');
    if (screen.name !== 'session') return;
    expect(screen.plan.kind).toBe('daily');
    expect(screen.plan.cards.length).toBeGreaterThan(0);
  });

  it('« Aller plus loin », « Mes mots » et « Réglages » mènent à leur écran', async () => {
    const app = await start();
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    button('Aller plus loin').click();
    button('Mes mots').click();
    button('Réglages').click();
    expect(go.mock.calls.map((c) => c[0].name)).toEqual(['more', 'words', 'settings']);
  });

  it("applique la taille du texte enregistrée dès l'ouverture", async () => {
    const p = emptyProgress();
    p.settings.textSize = 'normal';
    await start(p);
    expect(document.documentElement.classList.contains('taille-normal')).toBe(true);
  });
});

describe('navigation', () => {
  it("un écran secondaire propose de revenir à l'accueil", async () => {
    const app = await start();
    app.go({ name: 'words' });
    expect(root.querySelector('h1')?.textContent).toBe(T.words.title);
    button('Retour').click();
    expect(mainButton().textContent).toContain('Commencer');
  });

  it("retour du téléphone : vers l'accueil depuis un autre écran, le crochet de l'écran d'abord", async () => {
    const app = await start();
    app.go({ name: 'settings' });
    expect(root.textContent).toContain('Taille du texte');
    app.back();
    expect(mainButton()).toBeTruthy();

    app.go({ name: 'words' });
    const hook = vi.fn();
    app.onBack = hook;
    app.back();
    expect(hook).toHaveBeenCalledTimes(1);
    expect(root.querySelector('h1')?.textContent).toBe(T.words.title);

    app.go({ name: 'home' });
    expect(app.onBack).toBeNull();
  });
});

describe('réglages', () => {
  async function openSettings(p?: Progress): Promise<App> {
    const app = await start(p);
    button('Réglages').click();
    return app;
  }

  it('changer la taille du texte change la classe de <html> et enregistre', async () => {
    const app = await openSettings();
    expect(document.documentElement.classList.contains('taille-grand')).toBe(true);

    button('Très grand').click();
    await flush();
    const html = document.documentElement.classList;
    expect(html.contains('taille-tres-grand')).toBe(true);
    expect(html.contains('taille-grand')).toBe(false);
    expect(app.progress.settings.textSize).toBe('tres-grand');
    expect((await loadProgress(store)).settings.textSize).toBe('tres-grand');
    expect(button('Très grand').getAttribute('aria-pressed')).toBe('true');
    expect(button('Normal').getAttribute('aria-pressed')).toBe('false');
  });

  it('« Voix lente » et « Répéter au micro » sont enregistrés tout de suite', async () => {
    await openSettings();
    const slow = root.querySelector<HTMLElement>('[data-reglage="slowVoice"]')!;
    const speak = root.querySelector<HTMLElement>('[data-reglage="speakCards"]')!;
    expect(slow.textContent).toContain('Voix lente');
    expect(speak.textContent).toContain('Répéter au micro');

    [...slow.querySelectorAll('button')].find((b) => b.textContent === 'Oui')!.click();
    await flush();
    expect((await loadProgress(store)).settings.slowVoice).toBe(true);

    [...speak.querySelectorAll('button')].find((b) => b.textContent === 'Non')!.click();
    await flush();
    const saved = await loadProgress(store);
    expect(saved.settings.speakCards).toBe(false);
    expect(saved.settings.slowVoice).toBe(true);
  });

  it('« Tester le son » dit Hello! à la vitesse choisie', async () => {
    const p = emptyProgress();
    p.settings.slowVoice = true;
    await openSettings(p);
    button('Tester le son').click();
    await flush();
    expect(voice.calls).toContainEqual({ method: 'speak', text: 'Hello!', slow: true });
    expect(root.textContent).not.toContain('Installer la voix anglaise');
  });

  it('sans voix anglaise : une phrase simple et « Installer la voix anglaise »', async () => {
    voice.englishVoice = false;
    await openSettings();
    button('Tester le son').click();
    await flush();
    button('Installer la voix anglaise').click();
    await flush();
    expect(voice.calls.some((c) => c.method === 'openVoiceSetup')).toBe(true);
  });

  it("« Retour » ramène à l'accueil", async () => {
    await openSettings();
    button('Retour').click();
    expect(mainButton()).toBeTruthy();
  });
});

describe('magasin défaillant', () => {
  it("une lecture qui échoue : l'accueil s'affiche quand même", async () => {
    const broken = { get: () => Promise.reject(new Error('lecture')), set: async () => {} };
    await startApp(root, { voice, store: broken, rng: seeded(1), now });
    expect(mainButton().textContent).toContain('Commencer');
  });

  it("un enregistrement qui échoue : changer un réglage ne plante pas et le choix affiché reste juste", async () => {
    const broken = { get: async () => null, set: () => Promise.reject(new Error('écriture')) };
    const app = await startApp(root, { voice, store: broken, rng: seeded(1), now });
    button('Réglages').click();
    const target = [...root.querySelectorAll<HTMLButtonElement>('[data-reglage="textSize"] button')][2];
    target.click();
    await flush();
    expect(app.progress.settings.textSize).toBe('tres-grand');
    expect(target.getAttribute('aria-pressed')).toBe('true');
  });
});

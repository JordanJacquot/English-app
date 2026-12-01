import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { seeded } from '../helpers/rng';
import { T } from '../../src/ui/texts';
import { fr } from '../../src/ui/dom';
import { previewDaily } from '../../src/core/session';
import { allLessons } from '../../src/content';
import type { Item } from '../../src/content/types';

// L'annonce de l'accueil, observée sans rien changer à ce qu'elle rend.
vi.mock('../../src/core/session', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/session')>();
  return { ...real, previewDaily: vi.fn(real.previewDaily) };
});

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
});

afterEach(() => {
  vi.restoreAllMocks();
  setVisibility('visible');
});

function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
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

const voiceChecks = (): number => voice.calls.filter((c) => c.method === 'hasEnglishVoice').length;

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
    expect(root.querySelector('.tuile')).toBeNull();
    expect(root.textContent).not.toContain('appris');
    expect(root.textContent).not.toContain('présence');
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

  it('deux tuiles de compteurs, au singulier pour 1', async () => {
    await start({
      ...emptyProgress(),
      items: { 't1-l1-hello': { level: 1, due: '2026-12-02', known: false, misses: 0, last: null } },
      daysVisited: ['2026-11-28', '2026-11-30'],
    });
    const tiles = [...root.querySelectorAll('.tuile')].map((t) => t.textContent);
    expect(tiles).toEqual(['1' + T.home.learnedLabel(1), '2' + T.home.daysLabel(2)]);
    expect(T.home.learnedLabel(1)).toBe('mot appris');
    expect(T.home.daysLabel(2)).toBe('jours de présence');
  });

  it('une tuile à 0 est absente', async () => {
    await start({ ...emptyProgress(), daysVisited: ['2026-11-30'] });
    const tiles = [...root.querySelectorAll('.tuile')].map((t) => t.textContent);
    expect(tiles).toEqual(['1' + T.home.daysLabel(1)]);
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

  it('les onglets « Parcours », « Progrès » et « Réglages » mènent à leur écran', async () => {
    const app = await start();
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    button(T.tabs.more).click();
    button(T.tabs.progress).click();
    button(T.tabs.settings).click();
    expect(go.mock.calls.map((c) => c[0].name)).toEqual(['more', 'progress', 'settings']);
    // Plus de liens en double hors de la barre d'onglets.
    expect(root.textContent).not.toContain('Aller plus loin');
    expect(root.querySelectorAll('main button').length).toBe(2); // le bouton jour / nuit et « Commencer »
  });

  it("applique la taille du texte enregistrée dès l'ouverture", async () => {
    const p = emptyProgress();
    p.settings.textSize = 'normal';
    await start(p);
    expect(document.documentElement.classList.contains('taille-normal')).toBe(true);
  });
});

describe('annonce de la séance du jour', () => {
  const lessons = allLessons();
  const program = lessons.flatMap((l) => l.items);

  /** Les éléments donnés vus, à revoir le jour donné, et les leçons dont tout est vu marquées faites. */
  function seen(items: Item[], due: string): Progress {
    const p = emptyProgress();
    for (const it of items) p.items[it.id] = { level: 1, due, known: false, misses: 0, last: null };
    p.lessonsDone = lessons.filter((l) => l.items.every((it) => p.items[it.id])).map((l) => l.id);
    return p;
  }

  const STATES: [string, () => Progress][] = [
    ['vide', () => emptyProgress()],
    ['12 éléments à revoir', () => seen(program.slice(0, 12), '2026-11-30')],
    ['leçon à moitié vue', () => seen(lessons[0].items.slice(0, Math.ceil(lessons[0].items.length / 2)), '2026-12-10')],
    ['programme fini, rien à revoir', () => seen(program, '2026-12-10')],
    ['tout marqué fait, rien de vu', () => ({ ...emptyProgress(), lessonsDone: lessons.map((l) => l.id) })],
    ['séance déjà faite aujourd’hui', () => ({ ...seen(program.slice(0, 6), '2026-11-30'), lastDailyDone: TODAY })],
  ];

  it.each(STATES)('%s : les nombres annoncés sont ceux de la séance lancée', async (_, make) => {
    const app = await start(make());
    const preview = previewDaily(app.progress, TODAY);
    const card = root.querySelector<HTMLElement>('.seance-du-jour')!;
    expect(card.querySelector('.bouton-principal')).toBe(mainButton());
    const text = card.textContent ?? '';

    if (preview.kind === 'review') {
      expect(text).toContain(T.home.reviewAll);
      expect(text).not.toContain('nouveau');
    } else {
      expect(text).not.toContain(T.home.reviewAll);
      if (preview.fresh > 0) expect(text).toContain(T.home.fresh(preview.fresh));
      else expect(text).not.toContain('nouveau');
      if (preview.review > 0) expect(text).toContain(T.home.toReview(preview.review));
      else expect(text).not.toContain('à revoir');
    }
    // La scène à écouter et le jeu, seulement quand la séance en contient, chacun sur sa ligne avec une petite icône.
    const extras = [...card.querySelectorAll('.seance-extra')];
    expect(extras.map((e) => e.textContent)).toEqual(
      [preview.scene && T.home.withScene, preview.game && T.home.withGame].filter((t) => typeof t === 'string'),
    );
    for (const e of extras) expect(e.querySelector('svg')).not.toBeNull();

    const before = app.progress;
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    mainButton().click();
    const screen = go.mock.calls[0][0];
    if (screen.name !== 'session') throw new Error('pas de séance lancée');
    expect(screen.plan.kind).toBe(preview.kind);
    // Les nouveautés : les cartes découvrir. Les mots à revoir : les mots dus qui ont un exercice (en révision
    // libre, les mots appris tirés au hasard), hors cartes dire et jeu.
    const cards = screen.plan.cards;
    expect(cards.filter((c) => c.type === 'discover').length).toBe(preview.fresh);
    const warm = cards.filter((c) => {
      const s = before.items[c.item.id];
      if (s === undefined || ['speak', 'match', 'memory', 'discover'].includes(c.type)) return false;
      return screen.plan.kind === 'review' || s.due <= TODAY;
    });
    expect(new Set(warm.map((c) => c.item.id)).size).toBe(preview.review);
    expect(cards.some((c) => c.type === 'scene')).toBe(preview.scene);
    expect(cards.some((c) => c.type === 'match' || c.type === 'memory')).toBe(preview.game);
  });

  it('les états essayés couvrent les deux sortes de séance et les deux sortes de mots', () => {
    const previews = STATES.map(([, make]) => previewDaily(make(), TODAY));
    expect(previews.some((p) => p.kind === 'review')).toBe(true);
    expect(previews.some((p) => p.kind === 'daily' && p.fresh > 0 && p.review > 0)).toBe(true);
    expect(previews.some((p) => p.kind === 'daily' && p.fresh > 0 && p.review === 0)).toBe(true);
    // Avec et sans scène ; un jeu (chaque séance du jour en a un, dès 4 mots, ceux du jour compris).
    expect(previews.some((p) => p.scene)).toBe(true);
    expect(previews.some((p) => !p.scene)).toBe(true);
    expect(previews.some((p) => p.game)).toBe(true);
  });

  it('les mots simples de l’annonce : une scène à écouter, un jeu', async () => {
    expect(T.home.withScene).toBe('une scène à écouter');
    expect(T.home.withGame).toBe('un jeu');
    await start();
    const card = root.querySelector<HTMLElement>('.seance-du-jour')!;
    // Première séance : la scène de la première leçon, puis un jeu.
    expect([...card.querySelectorAll('.seance-extra')].map((e) => e.textContent)).toEqual([T.home.withScene, T.home.withGame]);
    expect([...card.querySelectorAll('.seance-extra svg')].map((s) => s.getAttribute('data-icone'))).toEqual(['bubble', 'memory']);
  });
  it('la leçon en cours : son titre, son rang et sa progression', async () => {
    const half = Math.ceil(lessons[0].items.length / 2);
    await start(seen(lessons[0].items.slice(0, half), '2026-12-10'));
    const card = root.querySelector<HTMLElement>('.carte-lecon')!;
    expect(card.textContent).toContain(T.home.lesson);
    expect(card.textContent).toContain(fr(lessons[0].title));
    expect(card.textContent).toContain(T.home.lessonOf(1, lessons.length));
    const bar = card.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-label')).toBe(T.home.lessonProgress);
    expect(bar.getAttribute('aria-valuenow')).toBe(String(Math.round((half / lessons[0].items.length) * 100)));
    expect((bar.firstElementChild as HTMLElement).style.width).toBe(`${Math.round((half / lessons[0].items.length) * 100)}%`);
  });

  it('programme fini : pas de carte de leçon en cours', async () => {
    await start(seen(program, '2026-12-10'));
    expect(root.querySelector('.carte-lecon')).toBeNull();
    expect(root.textContent).not.toContain(T.home.lesson);
  });
});

describe('navigation', () => {
  it("un écran secondaire propose de revenir à l'accueil par la barre d'onglets, sans bouton « Retour »", async () => {
    const app = await start();
    app.go({ name: 'progress' });
    expect(root.querySelector('h1')?.textContent).toBe(T.progress.title);
    expect(buttons().some((b) => b.textContent === 'Retour')).toBe(false);
    button('Accueil').click();
    expect(mainButton().textContent).toContain('Commencer');
  });

  it("retour du téléphone : vers l'accueil depuis un autre écran, le crochet de l'écran d'abord", async () => {
    const app = await start();
    app.go({ name: 'settings' });
    expect(root.textContent).toContain('Taille du texte');
    app.back();
    expect(mainButton()).toBeTruthy();

    app.go({ name: 'progress' });
    const hook = vi.fn();
    app.onBack = hook;
    app.back();
    expect(hook).toHaveBeenCalledTimes(1);
    expect(root.querySelector('h1')?.textContent).toBe(T.progress.title);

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

  it("l'onglet « Accueil » ramène à l'accueil, sans bouton « Retour »", async () => {
    await openSettings();
    expect(buttons().some((b) => b.textContent === 'Retour')).toBe(false);
    button('Accueil').click();
    expect(mainButton()).toBeTruthy();
  });
});

describe('son anglais absent', () => {
  it('sans voix anglaise : un avis calme et « Installer la voix anglaise », qui ouvre l’installation', async () => {
    voice.englishVoice = false;
    const app = await startSettled();
    expect(app.hasVoice).toBe(false);
    expect(T.home.noVoice).toBe("La voix anglaise n'est pas encore installée sur ce téléphone.");
    expect(T.home.installVoice).toBe(T.settings.installVoice);
    expect(root.textContent).toContain(T.home.noVoice);
    const notice = root.querySelector('.avis-son')!;
    expect(notice).not.toBeNull();
    expect(notice.className).not.toContain('etat-faux');
    button(T.home.installVoice).click();
    await flush();
    expect(voice.calls.some((c) => c.method === 'openVoiceSetup')).toBe(true);
  });

  it('sans voix anglaise, l’annonce décrit la séance sans voix ; avec la voix, la séance avec voix', async () => {
    voice.englishVoice = false;
    const app = await startSettled();
    expect(app.hasVoice).toBe(false);
    expect(vi.mocked(previewDaily).mock.calls.at(-1)).toEqual([app.progress, TODAY, false]);
    root.innerHTML = '';
    voice.englishVoice = true;
    const other = await startSettled();
    expect(other.hasVoice).toBe(true);
    expect(vi.mocked(previewDaily).mock.calls.at(-1)).toEqual([other.progress, TODAY, true]);
  });

  it('voix anglaise présente : pas d’avis', async () => {
    const app = await start();
    await flush();
    expect(app.hasVoice).toBe(true);
    expect(root.textContent).not.toContain(T.home.noVoice);
    expect(root.querySelector('.avis-son')).toBeNull();
  });

  it('réponse pas encore connue : pas d’avis', async () => {
    voice.hasEnglishVoice = () => new Promise<boolean>(() => {});
    const app = await start();
    await flush();
    expect(app.hasVoice).toBeNull();
    expect(root.textContent).not.toContain(T.home.noVoice);
  });

  it('la vérification ne bloque pas l’accueil', async () => {
    voice.hasEnglishVoice = () => new Promise<boolean>(() => {});
    await start();
    expect(mainButton().textContent).toContain('Commencer');
  });

  it('au retour dans l’appli, la voix est revérifiée et l’avis disparaît si elle est là', async () => {
    voice.englishVoice = false;
    const app = await startSettled();
    expect(root.textContent).toContain(T.home.noVoice);
    voice.englishVoice = true;
    setVisibility('hidden');
    setVisibility('visible');
    await flush();
    expect(app.hasVoice).toBe(true);
    expect(root.textContent).not.toContain(T.home.noVoice);
  });

  it('réglages : « Tester le son » et « Installer la voix anglaise » mettent à jour ce que sait l’appli', async () => {
    const app = await start();
    await flush();
    voice.englishVoice = false;
    button('Réglages').click();
    vi.useFakeTimers();
    try {
      button('Tester le son').click();
      await vi.advanceTimersByTimeAsync(0);
      // L'aide s'affiche tout de suite, mais l'appli attend la confirmation avant de croire qu'il n'y a pas de voix.
      expect(root.textContent).toContain(T.settings.noVoice);
      expect(app.hasVoice).toBe(true);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(app.hasVoice).toBe(false);
    } finally {
      vi.useRealTimers();
    }
    voice.englishVoice = true;
    button('Installer la voix anglaise').click();
    await flush();
    expect(app.hasVoice).toBe(true);
    button('Accueil').click();
    expect(root.textContent).not.toContain(T.home.noVoice);
  });
});

describe('confirmation de l’absence de voix', () => {
  /** hasEnglishVoice répond tour à tour les valeurs données, puis la dernière. */
  function answers(...list: boolean[]): void {
    let n = 0;
    voice.hasEnglishVoice = async () => {
      voice.calls.push({ method: 'hasEnglishVoice' });
      return list[Math.min(n++, list.length - 1)];
    };
  }

  async function withTimers(run: () => Promise<void>): Promise<void> {
    vi.useFakeTimers();
    try {
      await run();
    } finally {
      vi.useRealTimers();
    }
  }

  it('faux puis vrai à la deuxième demande : vrai, et jamais d’avis', () =>
    withTimers(async () => {
      answers(false, true);
      const app = await start();
      await vi.advanceTimersByTimeAsync(0);
      expect(app.hasVoice).toBeNull();
      expect(root.querySelector('.avis-son')).toBeNull();
      await vi.advanceTimersByTimeAsync(2_500);
      expect(app.hasVoice).toBe(true);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(app.hasVoice).toBe(true);
      expect(root.querySelector('.avis-son')).toBeNull();
      expect(voiceChecks()).toBe(2);
    }));

  it('trois fois faux : faux, et l’avis n’apparaît qu’après la troisième réponse', () =>
    withTimers(async () => {
      answers(false);
      const app = await start();
      await vi.advanceTimersByTimeAsync(0);
      expect(app.hasVoice).toBeNull();
      await vi.advanceTimersByTimeAsync(2_500);
      expect(app.hasVoice).toBeNull();
      expect(root.querySelector('.avis-son')).toBeNull();
      expect(voiceChecks()).toBe(2);
      await vi.advanceTimersByTimeAsync(2_500);
      expect(voiceChecks()).toBe(3);
      expect(app.hasVoice).toBe(false);
      expect(root.querySelector('.avis-son')).not.toBeNull();
    }));

  it('vrai tout de suite : vrai sans attente, une seule demande', () =>
    withTimers(async () => {
      answers(true);
      const app = await start();
      await vi.advanceTimersByTimeAsync(0);
      expect(app.hasVoice).toBe(true);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(voiceChecks()).toBe(1);
    }));

  it('une vérification plus récente annule les reprises de la plus ancienne', () =>
    withTimers(async () => {
      answers(false);
      await start();
      await vi.advanceTimersByTimeAsync(1_000);
      setVisibility('visible');
      await vi.advanceTimersByTimeAsync(10_000);
      // 1 demande de la première vérification, puis 3 de la seconde.
      expect(voiceChecks()).toBe(4);
    }));

  it('appli retirée de la page : les reprises sont abandonnées', () =>
    withTimers(async () => {
      answers(false);
      await start();
      await vi.advanceTimersByTimeAsync(0);
      document.body.innerHTML = '';
      await vi.advanceTimersByTimeAsync(10_000);
      expect(voiceChecks()).toBe(1);
    }));
});

describe('retour au premier plan', () => {
  it('accueil resté ouvert la nuit : au retour, de nouveau « Commencer »', async () => {
    await start({ ...emptyProgress(), lastDailyDone: TODAY });
    expect(mainButton().textContent).toContain('Continuer');
    clock = new Date(2026, 11, 2, 8, 0, 0);
    setVisibility('hidden');
    expect(mainButton().textContent).toContain('Continuer');
    setVisibility('visible');
    expect(mainButton().textContent).toContain('Commencer');
    expect(root.textContent).not.toContain(T.home.doneToday);
  });

  it('un seul écouteur : un retour revérifie la voix une seule fois', async () => {
    await start();
    await flush();
    const before = voiceChecks();
    setVisibility('visible');
    await flush();
    expect(voiceChecks()).toBe(before + 1);
  });

  it('sur un autre écran, le retour ne change pas d’écran', async () => {
    await start();
    button('Réglages').click();
    setVisibility('hidden');
    setVisibility('visible');
    await flush();
    expect(root.querySelector('.ecran.reglages')).not.toBeNull();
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

  it("un réglage dont l'enregistrement rejette : l'erreur est seulement notée, le choix affiché reste juste", async () => {
    const app = await start();
    app.save = () => Promise.reject(new Error('écriture'));
    button('Réglages').click();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const sizes = [...root.querySelectorAll<HTMLButtonElement>('[data-reglage="textSize"] button')];
    sizes[2].click();
    await flush();
    expect(warn).toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(sizes[2].getAttribute('aria-pressed')).toBe('false');
    expect(sizes[1].getAttribute('aria-pressed')).toBe('true');
  });
});

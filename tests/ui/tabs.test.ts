import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { icon, type IconName } from '../../src/ui/icons';
import { tabBar } from '../../src/ui/tabs';
import { T } from '../../src/ui/texts';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore } from '../helpers/memory-store';
import { seeded } from '../helpers/rng';

const now = () => new Date(2026, 11, 1, 10, 0, 0);

let root: HTMLElement;
let voice: FakeVoice;

beforeEach(() => {
  document.documentElement.className = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  voice = fakeVoice();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const start = (): Promise<App> => startApp(root, { voice, store: memoryStore(), rng: seeded(1), now });

const TABS = [
  { name: 'home', label: T.tabs.home },
  { name: 'more', label: T.tabs.more },
  { name: 'progress', label: T.tabs.progress },
  { name: 'settings', label: T.tabs.settings },
] as const;

describe('barre d’onglets', () => {
  it('quatre vrais boutons, icône au-dessus du libellé, dans l’ordre', async () => {
    const app = await start();
    const nav = tabBar(app, 'home');
    expect(nav.tagName).toBe('NAV');
    expect(nav.classList.contains('onglets')).toBe(true);
    expect(nav.getAttribute('aria-label')).toBe(T.tabs.label);
    const buttons = [...nav.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(TABS.map((t) => t.label));
    for (const b of buttons) {
      expect(b.type).toBe('button');
      expect(b.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    }
  });

  it('Accueil, Parcours, Progrès, Réglages ; Progrès avec une courbe qui monte', async () => {
    const app = await start();
    const buttons = [...tabBar(app, 'home').querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Accueil', 'Parcours', 'Progrès', 'Réglages']);
    expect(buttons.map((b) => b.querySelector('svg')!.getAttribute('data-icone'))).toEqual(['home', 'path', 'chart', 'sliders']);
  });

  it.each(TABS.map((t) => t.name))('onglet courant « %s » : lui seul est marqué', async (current) => {
    const app = await start();
    const buttons = [...tabBar(app, current).querySelectorAll('button')];
    const marked = buttons.filter((b) => b.getAttribute('aria-current') === 'page');
    expect(marked.length).toBe(1);
    expect(marked[0].textContent).toBe(TABS.find((t) => t.name === current)!.label);
  });

  it('chaque bouton mène à son écran et coupe le son en cours', async () => {
    const app = await start();
    const nav = tabBar(app, 'progress');
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    for (const b of nav.querySelectorAll('button')) b.click();
    expect(go.mock.calls.map((c) => c[0].name)).toEqual(TABS.map((t) => t.name));
    expect(voice.calls.filter((c) => c.method === 'stop').length).toBe(4);
  });

  it('l’accueil l’affiche, onglet Accueil marqué, et réserve sa hauteur', async () => {
    await start();
    const nav = root.querySelector('nav.onglets')!;
    expect(nav).not.toBeNull();
    expect(nav.querySelector('[aria-current="page"]')!.textContent).toBe(T.tabs.home);
    expect(root.querySelector('main')!.classList.contains('avec-onglets')).toBe(true);
  });
});

describe('icônes', () => {
  const NAMES: IconName[] = [
    'home',
    'path',
    'book',
    'sliders',
    'sun',
    'moon',
    'close',
    'sound',
    'turtle',
    'mic',
    'check',
    'arrow',
    'play',
    'again',
    'truefalse',
    'gap',
    'letters',
    'match',
    'memory',
    'rotate',
    'bubble',
    'tiles',
    'bubbles',
    'chart',
  ];

  it.each(NAMES)('« %s » : un dessin en traits, de la couleur du texte, caché au lecteur d’écran', (name) => {
    const svg = icon(name);
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    const width = Number(svg.getAttribute('stroke-width'));
    expect(width).toBeGreaterThanOrEqual(2);
    expect(width).toBeLessThanOrEqual(2.6);
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('data-icone')).toBe(name);
    expect(svg.children.length).toBeGreaterThan(0);
    for (const part of svg.querySelectorAll('[fill]')) expect(part.getAttribute('fill')).toBe('currentColor');
  });

  it('chaque appel donne un nouveau dessin', () => {
    expect(icon('home')).not.toBe(icon('home'));
  });
});

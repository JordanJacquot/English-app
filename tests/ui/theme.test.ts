/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { startApp } from '../../src/ui/app';
import { applyTheme, THEME_COLORS } from '../../src/ui/theme';
import { T } from '../../src/ui/texts';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { fakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { flush } from '../helpers/play';
import { seeded } from '../helpers/rng';

/** La feuille de style lue comme texte (les tests sont lancés depuis la racine du projet). */
const css = readFileSync(join(process.cwd(), 'src', 'ui', 'styles.css'), 'utf8');

const now = () => new Date(2026, 11, 1, 10, 0, 0);
const html = () => document.documentElement.classList;
const themeColor = () => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content;

let root: HTMLElement;
let store: MemoryStore;

beforeEach(() => {
  document.documentElement.className = '';
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  store = memoryStore();
});

async function start(p?: Progress) {
  if (p) await saveProgress(store, p);
  return startApp(root, { voice: fakeVoice(), store, rng: seeded(1), now });
}

describe('applyTheme', () => {
  it('pose la classe du thème, retire l’autre, et ne touche pas à la taille du texte', () => {
    html().add('taille-grand');
    applyTheme('nuit');
    expect(html().contains('theme-nuit')).toBe(true);
    expect(html().contains('theme-jour')).toBe(false);
    applyTheme('jour');
    expect(html().contains('theme-jour')).toBe(true);
    expect(html().contains('theme-nuit')).toBe(false);
    expect(html().contains('taille-grand')).toBe(true);
  });

  it('la couleur de la barre du téléphone suit le fond du thème', () => {
    applyTheme('nuit');
    expect(themeColor()).toBe(THEME_COLORS.nuit);
    applyTheme('jour');
    expect(themeColor()).toBe(THEME_COLORS.jour);
    expect(document.querySelectorAll('meta[name="theme-color"]').length).toBe(1);
  });
});

describe('thème au démarrage', () => {
  it('sans réglage enregistré : mode jour', async () => {
    await start();
    expect(html().contains('theme-jour')).toBe(true);
    expect(html().contains('theme-nuit')).toBe(false);
  });

  it('le thème enregistré est appliqué dès l’ouverture', async () => {
    const p = emptyProgress();
    p.settings.theme = 'nuit';
    await start(p);
    expect(html().contains('theme-nuit')).toBe(true);
    expect(html().contains('theme-jour')).toBe(false);
    expect(themeColor()).toBe(THEME_COLORS.nuit);
  });
});

describe('bouton jour / nuit de l’accueil', () => {
  const toggle = () => root.querySelector<HTMLButtonElement>('.bouton-theme')!;
  const shownIcon = () => toggle().querySelector('svg')?.getAttribute('data-icone');

  it('bascule, enregistre, et change d’icône et d’étiquette', async () => {
    const app = await start();
    expect(toggle().getAttribute('aria-label')).toBe(T.home.toNight);
    expect(shownIcon()).toBe('moon');

    toggle().click();
    await flush();
    expect(html().contains('theme-nuit')).toBe(true);
    expect(html().contains('theme-jour')).toBe(false);
    expect(app.progress.settings.theme).toBe('nuit');
    expect((await loadProgress(store)).settings.theme).toBe('nuit');
    expect(toggle().getAttribute('aria-label')).toBe(T.home.toDay);
    expect(shownIcon()).toBe('sun');

    toggle().click();
    await flush();
    expect(html().contains('theme-jour')).toBe(true);
    expect((await loadProgress(store)).settings.theme).toBe('jour');
    expect(toggle().getAttribute('aria-label')).toBe(T.home.toNight);
    expect(shownIcon()).toBe('moon');
  });

  it('ne change rien d’autre dans la progression', async () => {
    const p = emptyProgress();
    p.settings.textSize = 'tres-grand';
    p.settings.slowVoice = true;
    p.daysVisited = ['2026-11-30'];
    const app = await start(p);
    toggle().click();
    await flush();
    expect(app.progress).toEqual({ ...p, settings: { ...p.settings, theme: 'nuit' } });
    expect(html().contains('taille-tres-grand')).toBe(true);
  });
});

/** Les variables du tableau des couleurs, à définir dans les deux thèmes. */
const TABLE = [
  'fond',
  'carte',
  'bordure',
  'texte',
  'texte-doux',
  'accent',
  'sur-accent',
  'accent-fonce',
  'touche',
  'touche-fond',
  'touche-texte',
  'juste-fond',
  'juste-trait',
  'juste-texte',
  'faux-fond',
  'faux-trait',
  'faux-texte',
];

const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Le contenu du bloc `.theme-<nom> { ... }`. */
function block(name: 'jour' | 'nuit'): string {
  const found = new RegExp(`\\.theme-${name}\\s*\\{([^}]*)\\}`).exec(withoutComments);
  if (!found) throw new Error(`pas de bloc .theme-${name}`);
  return found[1];
}

function variables(name: 'jour' | 'nuit'): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block(name).matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/** Rapport de contraste entre deux couleurs #RRGGBB, selon la formule des règles d'accessibilité du web. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string): number => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, bl] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe('feuille de style', () => {
  it.each(['jour', 'nuit'] as const)('le thème %s définit chaque variable du tableau, en #RRGGBB', (name) => {
    const vars = variables(name);
    for (const v of TABLE) expect(vars[v], `--${v}`).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });

  it('les deux thèmes définissent exactement les mêmes variables', () => {
    expect(Object.keys(variables('nuit')).sort()).toEqual(Object.keys(variables('jour')).sort());
  });

  it('le fond de chaque thème est la couleur donnée à la barre du téléphone', () => {
    expect(variables('jour').fond.toUpperCase()).toBe(THEME_COLORS.jour);
    expect(variables('nuit').fond.toUpperCase()).toBe(THEME_COLORS.nuit);
  });

  it('aucune couleur en dur hors des deux blocs de thème', () => {
    const outside = withoutComments.replace(block('jour'), '').replace(block('nuit'), '');
    const bad: string[] = [];
    for (const m of outside.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/g)) {
      const [decl, prop, value] = m;
      if (/#[0-9a-f]{3,8}\b/i.test(value)) bad.push(decl);
      for (const fn of value.matchAll(/\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/gi)) {
        if (!(prop === 'box-shadow' && fn[1].toLowerCase() === 'rgba')) bad.push(decl);
      }
      if (/\b(white|black|red|green|blue|yellow|orange|purple|violet|gray|grey|pink|navy|teal|silver|gold)\b/i.test(value)) {
        bad.push(decl);
      }
    }
    expect(bad).toEqual([]);
  });

  /** Texte : 4,5 pour 1 au moins. Contours et repères utiles (focus, états, remplissage) : 3 pour 1. */
  const TEXT_PAIRS: [string, string][] = [
    ['texte', 'fond'],
    ['texte', 'carte'],
    ['texte-doux', 'fond'],
    ['texte-doux', 'carte'],
    ['texte-doux', 'bordure'],
    ['sur-accent', 'accent'],
    ['accent-fonce', 'fond'],
    ['accent-fonce', 'carte'],
    ['juste-texte', 'juste-fond'],
    ['faux-texte', 'faux-fond'],
    ['touche-texte', 'touche-fond'],
    ['vedette-texte', 'vedette-fond'],
    ['vedette-texte', 'vedette-cercle'],
    ['vedette-bouton-texte', 'vedette-bouton-fond'],
  ];
  const MARK_PAIRS: [string, string][] = [
    ['focus', 'fond'],
    ['focus', 'carte'],
    ['accent', 'fond'],
    ['juste-trait', 'fond'],
    ['faux-trait', 'fond'],
  ];

  it.each(['jour', 'nuit'] as const)('thème %s : chaque texte et chaque repère se lit assez', (name) => {
    const vars = variables(name);
    const fails: string[] = [];
    const check = (pairs: [string, string][], min: number) => {
      for (const [fg, bg] of pairs) {
        const ratio = contrast(vars[fg], vars[bg]);
        if (!(ratio >= min)) fails.push(`--${fg} sur --${bg} : ${ratio.toFixed(2)}`);
      }
    };
    check(TEXT_PAIRS, 4.5);
    check(MARK_PAIRS, 3);
    expect(fails).toEqual([]);
  });

  it('la police est celle de l’appli, avec une police du téléphone en secours', () => {
    expect(css).toContain("font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif");
  });

  it('les animations sont coupées quand le téléphone demande moins de mouvement', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
});

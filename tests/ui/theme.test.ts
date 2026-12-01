/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('un enregistrement qui échoue est seulement noté, sans erreur', async () => {
    const app = await start();
    app.save = () => Promise.reject(new Error('écriture'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      toggle().click();
      await flush();
      expect(warn).toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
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
    ['juste-texte', 'fond'],
    ['touche-texte', 'fond'],
    // Bulles d'une petite conversation : l'autre personne (texte et traduction sur la teinte de carte), puis
    // l'apprenante (bulle pleine d'accent).
    ['texte-doux', 'carte'],
    ['sur-accent', 'accent'],
    // Relier : le mot choisi (texte sur la teinte de carte) et le mot relié (texte et coche sur le fond juste).
    ['texte', 'carte'],
    ['juste-texte', 'juste-fond'],
  ];
  const MARK_PAIRS: [string, string][] = [
    ['focus', 'fond'],
    ['focus', 'carte'],
    // Sur la carte d'accent, l'anneau de focus prend la couleur du texte de la carte.
    ['vedette-texte', 'vedette-fond'],
    ['accent', 'fond'],
    // Le gros bouton rond d'écoute, plein d'accent, dans la carte teintée du mot.
    ['accent', 'carte'],
    ['juste-trait', 'fond'],
    ['juste-trait', 'carte'],
    ['faux-trait', 'fond'],
    ['faux-trait', 'carte'],
    ['contour', 'fond'],
    ['contour', 'carte'],
    // La pastille jaune de la carte d'accent.
    ['touche', 'vedette-fond'],
    // Relier : le contour épais du mot choisi et son point sur la teinte de carte, sur la page ; le contour du mot
    // relié sur la page.
    ['accent', 'carte'],
    ['accent', 'fond'],
    ['juste-trait', 'fond'],
  ];

  it('chaque variable de couleur utilisée par une règle figure dans au moins une paire contrôlée', () => {
    const outside = withoutComments.replace(block('jour'), '').replace(block('nuit'), '');
    const colors = Object.entries(variables('jour'))
      .filter(([, v]) => /^#[0-9A-Fa-f]{6}$/.test(v))
      .map(([k]) => k);
    const used = new Set([...outside.matchAll(/var\(--([a-z0-9-]+)\)/g)].map((m) => m[1]));
    const checked = new Set([...TEXT_PAIRS, ...MARK_PAIRS].flat());
    const missing = colors.filter((c) => used.has(c) && !checked.has(c));
    expect(missing).toEqual([]);
    // Le contrôle porte bien sur quelque chose.
    expect(colors.filter((c) => used.has(c)).length).toBeGreaterThan(15);
  });

  it('sur la carte d’accent, l’anneau de focus prend la couleur du texte de la carte', () => {
    expect(withoutComments).toMatch(/\.carte-accent :focus-visible\s*\{[^}]*outline-color:\s*var\(--vedette-texte\)/);
  });

  it('les éléments à toucher ont un contour visible', () => {
    for (const sel of ['\\.bouton', '\\.bouton-secondaire', '\\.bouton-icone', '\\.lecon-a-venir']) {
      expect(withoutComments, sel).toMatch(new RegExp(`(^|\\n)${sel}\\s*\\{[^}]*border(-color)?:[^;]*var\\(--contour\\)`));
    }
  });

  it('jamais de coupure au milieu d’un mot : ni « anywhere », ni césure automatique', () => {
    expect(withoutComments).not.toMatch(/overflow-wrap:\s*anywhere|word-break:\s*break-all|hyphens:\s*auto/);
  });

  it('libellés d’onglets sur une ligne, de 12 à 15 px selon la largeur de l’écran', () => {
    const rule = /\.onglet-nom\s*\{([^}]*)\}/.exec(withoutComments)![1];
    expect(rule).toMatch(/font-size:\s*clamp\(12px, 3\.6vw, 15px\)/);
    expect(rule).toMatch(/white-space:\s*nowrap/);
  });

  it('texte jamais sous 1rem, sauf les deux exceptions : libellés d’onglets et mots des cartes de jeu', () => {
    const below: string[] = [];
    for (const m of withoutComments.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const selector = m[1].trim();
      for (const f of m[2].matchAll(/font-size:\s*([^;]+);/g)) {
        const value = f[1].trim();
        // Les tailles de base posées sur <html> (réglage de la taille du texte).
        if (/^(:root|html\.taille-[a-z-]+)$/.test(selector) && /^\d+px$/.test(value)) continue;
        const smallest = /^clamp\(([^,]+),/.exec(value)?.[1].trim() ?? value;
        const rem = /^([\d.]+)rem$/.exec(smallest);
        if (!rem || Number(rem[1]) < 1) below.push(`${selector} : ${value}`);
      }
    }
    expect(below.sort()).toEqual(
      [
        '.onglet-nom : clamp(12px, 3.6vw, 15px)',
        '.memoire-mot : clamp(14px, 4.4vw, 1rem)',
        '.relier-mot : clamp(14px, 4.4vw, 1rem)',
      ].sort(),
    );
  });

  it('paires cachées : toujours deux colonnes, sans cadre qui défile ; Relier : un passage réduit à la verticale', () => {
    const rule = (sel: string): string => new RegExp(`(^|\\n)${sel}\\s*\\{([^}]*)\\}`).exec(withoutComments)![2];
    expect(rule('\\.memoire')).toMatch(/grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
    for (const sel of ['\\.memoire', '\\.memoire-carte', '\\.relier']) expect(rule(sel)).not.toMatch(/overflow/);
    expect(rule('\\.memoire-carte')).toMatch(/min-height:\s*72px/);
    expect(rule('\\.relier')).toMatch(/column-gap:\s*clamp\(24px, 8vw, 7rem\)/);
  });

  it('Relier : un mot choisi (contour d’accent épais, fond de carte) ne ressemble pas à un mot relié (fond juste, trait fin)', () => {
    const rule = (sel: string): string => new RegExp(`(^|\\n)${sel}\\s*\\{([^}]*)\\}`).exec(withoutComments)![2];
    const chosen = rule("\\.relier-mot\\[aria-pressed='true'\\]");
    expect(chosen).toMatch(/border-color:\s*var\(--accent\)/);
    expect(chosen).toMatch(/background:\s*var\(--carte\)/);
    // Contour épais : la bordure de 2 px plus un anneau intérieur de 2 px.
    expect(chosen).toMatch(/box-shadow:\s*inset 0 0 0 2px var\(--accent\)/);
    const matched = rule('\\.relier-mot\\.etat-juste');
    expect(matched).toMatch(/border-color:\s*var\(--juste-trait\)/);
    expect(matched).toMatch(/background:\s*var\(--juste-fond\)/);
    expect(matched).toMatch(/color:\s*var\(--juste-texte\)/);
    expect(matched).toMatch(/box-shadow:\s*none/);
  });

  it('les grands titres ont une taille bornée par la largeur de l’écran', () => {
    for (const sel of ['\\.titre', '\\.seance-grand', '\\.tuile-nombre']) {
      const rule = new RegExp(`(^|\\n)${sel}\\s*\\{([^}]*)\\}`).exec(withoutComments)![2];
      expect(rule, sel).toMatch(/font-size:\s*clamp\([\d.]+rem, [\d.]+vw, [\d.]+rem\)/);
    }
  });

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

describe('page de départ et licence', () => {
  const page = readFileSync(join(process.cwd(), 'index.html'), 'utf8');

  it('le fond posé avant la feuille de style et la barre du téléphone sont le fond du mode jour', () => {
    const inline = /html\s*\{\s*background:\s*(#[0-9A-Fa-f]{6});?\s*\}/.exec(page);
    expect(inline).not.toBeNull();
    expect(inline![1].toUpperCase()).toBe(variables('jour').fond.toUpperCase());
    expect(/<meta name="theme-color" content="(#[0-9A-Fa-f]{6})"/.exec(page)![1].toUpperCase()).toBe(THEME_COLORS.jour);
    expect(page).toMatch(/<html lang="fr" class="taille-grand theme-jour">/);
  });

  it('la licence de la police est dans le dépôt et dans l’appli construite', () => {
    const licence = readFileSync(join(process.cwd(), 'public', 'licences', 'PlusJakartaSans-OFL.txt'), 'utf8');
    expect(licence).toContain('SIL Open Font License, Version 1.1');
    expect(readFileSync(join(process.cwd(), 'README.md'), 'utf8')).toContain('public/licences/PlusJakartaSans-OFL.txt');
  });
});

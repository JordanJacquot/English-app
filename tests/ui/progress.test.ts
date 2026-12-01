/// <reference types="node" />
// L'écran « Progrès » : où elle en est, ses points forts, ses mots à revoir encore, son mois, tous ses mots.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allLessons, THEMES } from '../../src/content';
import type { Item } from '../../src/content/types';
import { DIALOGUES } from '../../src/content/dialogues';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import { planDifficult } from '../../src/core/session';
import type { ItemState } from '../../src/core/srs';
import { startApp, type App } from '../../src/ui/app';
import { fr } from '../../src/ui/dom';
import { T } from '../../src/ui/texts';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { flush, playSessionToEnd } from '../helpers/play';
import { seeded } from '../helpers/rng';

/** L'heure du téléphone, modifiable par un test (mardi 1er décembre 2026 par défaut). */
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
  voice = fakeVoice({ listening: false });
  store = memoryStore();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function open(p?: Progress): Promise<App> {
  if (p) await saveProgress(store, p);
  const app = await startApp(root, { voice, store, rng: seeded(1), now });
  app.go({ name: 'progress' });
  await flush();
  return app;
}

const lessons = allLessons();
const program = lessons.flatMap((l) => l.items);

const state = (level: ItemState['level'], misses = 0): ItemState => ({
  level,
  due: '2026-12-20',
  known: level === 5,
  misses,
  last: null,
});

/** Deux leçons voisines du programme : 3 éléments de la première, 2 de la seconde (ajoutés dans le désordre). */
function fiveSeen() {
  const [a, b] = lessons;
  const first = a.items.slice(0, 3);
  const second = b.items.slice(0, 2);
  const p = emptyProgress();
  for (const it of [...second, ...first].reverse()) p.items[it.id] = state(3);
  return { p, a, b, first, second };
}

function section(name: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-section="${name}"]`);
}

function buttonByText(text: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.textContent ?? '').trim() === text);
}

function showAll(): void {
  const b = section('mots')!.querySelector<HTMLButtonElement>('.voir-mots')!;
  b.click();
}

describe('Progrès : onglet et titre', () => {
  it('titre « Progrès », onglet Progrès marqué avec l’icône de courbe, place réservée', async () => {
    await open(fiveSeen().p);
    expect(T.progress.title).toBe('Progrès');
    expect(T.tabs.progress).toBe('Progrès');
    expect(root.querySelector('h1')!.textContent).toBe(T.progress.title);
    const current = root.querySelector('nav.onglets [aria-current="page"]')!;
    expect(current.textContent).toBe(T.tabs.progress);
    expect(current.querySelector('svg')!.getAttribute('data-icone')).toBe('chart');
    expect(root.querySelector('main')!.classList.contains('avec-onglets')).toBe(true);
  });

  it('les sections dans l’ordre : où j’en suis, points forts, mots à revoir encore, mon mois, tous mes mots', async () => {
    const { p, first } = fiveSeen();
    p.items[first[0].id] = state(1, 2);
    p.daysVisited = ['2026-12-01'];
    await open(p);
    const names = [...root.querySelectorAll<HTMLElement>('main > [data-section]')].map((s) => s.dataset.section);
    expect(names).toEqual(['ou', 'forces', 'revoir', 'mois', 'mots']);
    const titles = [...root.querySelectorAll<HTMLElement>('main > [data-section] > h2')].map((h) => h.textContent);
    expect(titles).toEqual([T.progress.where, T.progress.strengths, T.progress.difficult, T.progress.month, T.progress.allWords]);
  });

  it('le retour du téléphone arrête la voix et ramène à l’accueil ; plus de bouton « Retour »', async () => {
    const app = await open(fiveSeen().p);
    expect(buttonByText(T.common.back)).toBeUndefined();
    voice.calls.length = 0;
    app.back();
    expect(voice.calls.some((c) => c.method === 'stop')).toBe(true);
    expect(root.textContent).toContain(T.home.hello);
  });

  it('un appui sur un onglet arrête la voix et change d’écran', async () => {
    await open(fiveSeen().p);
    voice.calls.length = 0;
    [...root.querySelectorAll<HTMLButtonElement>('nav.onglets button')].find((b) => b.textContent === T.tabs.home)!.click();
    expect(voice.calls.some((c) => c.method === 'stop')).toBe(true);
    expect(root.textContent).toContain(T.home.hello);
  });

  it('ni pourcentage, ni note, ni niveau chiffré, ni série', async () => {
    const { p, first } = fiveSeen();
    p.items[first[0].id] = state(1, 3);
    p.skills = { ecoute: '1111', lecture: '1010', ecriture: '0000', parole: '' };
    p.daysVisited = ['2026-11-28', '2026-12-01'];
    await open(p);
    expect(root.textContent).not.toMatch(/%|note|niveau|score|série|d'affilée|manqué|raté|échec/i);
  });
});

describe('Progrès : rien d’appris encore', () => {
  it('une phrase chaleureuse et le gros bouton de l’accueil, qui lance la séance du jour ; aucune tuile', async () => {
    await open();
    expect(root.textContent).toContain(T.progress.empty);
    expect(root.querySelector('.tuile')).toBeNull();
    expect(root.querySelector('[data-section]')).toBeNull();
    expect(root.querySelector('.nouveaute')).toBeNull();
    const main = root.querySelector<HTMLButtonElement>('.bouton-principal')!;
    expect(main.textContent).toContain(T.home.start);
    main.click();
    expect(root.querySelector('[data-carte]')).not.toBeNull();
  });

  it('liste vide : barre d’onglets aussi, et pas de bouton « Retour »', async () => {
    await open();
    expect(root.querySelector('nav.onglets [aria-current="page"]')!.textContent).toBe(T.tabs.progress);
    expect(buttonByText(T.common.back)).toBeUndefined();
  });

  it('un élément hors du programme ne compte pas comme appris', async () => {
    const p = emptyProgress();
    p.items['inconnu-1'] = state(4);
    await open(p);
    expect(root.textContent).toContain(T.progress.empty);
  });
});

describe('Progrès : où j’en suis', () => {
  function mixed(): Progress {
    const p = emptyProgress();
    // 2 bien retenus (niveaux 4 et 5), 3 en cours, 2 à revoir encore ; un élément hors programme ignoré.
    [state(4), state(5), state(1), state(2), state(3, 1), state(1, 2), state(2, 4)].forEach(
      (s, i) => (p.items[program[i].id] = s),
    );
    p.items['inconnu-1'] = state(5);
    return p;
  }

  it('trois tuiles : bien retenus (niveau 4 ou 5), en cours, à revoir encore ; la phrase des mots appris', async () => {
    await open(mixed());
    const tiles = [...section('ou')!.querySelectorAll('.tuile')].map((t) => [
      t.querySelector('.tuile-nombre')!.textContent,
      t.querySelector('.tuile-nom')!.textContent,
    ]);
    expect(tiles).toEqual([
      ['2', T.progress.goodLabel(2)],
      ['3', T.progress.currentLabel],
      ['2', T.progress.difficultLabel],
    ]);
    expect(T.progress.goodLabel(2)).toBe('bien retenus');
    expect(T.progress.goodLabel(1)).toBe('bien retenu');
    expect(T.progress.currentLabel).toBe('en cours');
    expect(T.progress.difficultLabel).toBe('à revoir encore');
    expect(section('ou')!.textContent).toContain(T.home.learned(7));
  });

  it('les tuiles à 0 restent là, sans rien de rouge ni d’ambre', async () => {
    const p = emptyProgress();
    p.items[program[0].id] = state(1);
    await open(p);
    const numbers = [...section('ou')!.querySelectorAll('.tuile-nombre')].map((n) => n.textContent);
    expect(numbers).toEqual(['0', '1', '0']);
    expect(section('ou')!.querySelector('.etat-faux')).toBeNull();
  });

  it('« N situations jouées sur M » : les scènes rejouées du programme, sur toutes les scènes', async () => {
    const p = mixed();
    p.dialoguesDone = [DIALOGUES[0].id, DIALOGUES[4].id, 'inconnue'];
    await open(p);
    expect(section('ou')!.textContent).toContain(T.progress.scenes(2, DIALOGUES.length));
    expect(T.progress.scenes(2, 30)).toBe('2 situations jouées sur 30');
    expect(T.progress.scenes(1, 30)).toBe('1 situation jouée sur 30');
    expect(T.progress.scenes(0, 30)).toBe('0 situation jouée sur 30');
  });
});

describe('Progrès : mes points forts', () => {
  const rows = (): HTMLElement[] => [...section('forces')!.querySelectorAll<HTMLElement>('.force')];
  const filled = (r: HTMLElement): number => r.querySelectorAll('.cran-plein').length;

  it('quatre lignes dans l’ordre, une icône chacune ; rien d’essayé : jauges vides, « Pas encore essayé »', async () => {
    await open(fiveSeen().p);
    const labels = [T.progress.skills.ecoute, T.progress.skills.lecture, T.progress.skills.ecriture, T.progress.skills.parole];
    expect(labels).toEqual(["Comprendre à l'oreille", "Comprendre à l'écrit", 'Écrire', 'Parler']);
    expect(rows().map((r) => r.querySelector('.force-nom')!.textContent)).toEqual(labels);
    for (const r of rows()) {
      expect(r.querySelector('svg')).not.toBeNull();
      expect(r.querySelectorAll('.cran')).toHaveLength(5);
      expect(filled(r)).toBe(0);
      expect(r.querySelector('.force-mot')!.textContent).toBe(T.progress.levels[0]);
    }
    expect(T.progress.levels).toEqual(['Pas encore essayé', 'Ça commence', 'Ça vient', 'Bien', 'Très bien', 'Excellent']);
  });

  it('chaque jauge suit le niveau de la compétence, avec un mot simple et un texte pour le lecteur d’écran', async () => {
    const { p } = fiveSeen();
    // 100 % : 5 ; 75 % : 4 ; 50 % : 2 ; 0 % sur 4 essais : 1.
    p.skills = { ecoute: '11111', lecture: '1110', ecriture: '1100', parole: '0000' };
    await open(p);
    expect(rows().map(filled)).toEqual([5, 4, 2, 1]);
    expect(rows().map((r) => r.querySelector('.force-mot')!.textContent)).toEqual([
      'Excellent',
      'Très bien',
      'Ça vient',
      'Ça commence',
    ]);
    const gauge = rows()[0].querySelector('.jauge')!;
    expect(gauge.getAttribute('role')).toBe('img');
    expect(gauge.getAttribute('aria-label')).toBe(T.progress.gauge(T.progress.skills.ecoute, 'Excellent'));
    expect(T.progress.gauge("Comprendre à l'oreille", 'Bien')).toBe("Comprendre à l'oreille\u00a0: bien");
    // Aucun chiffre dans cette section.
    expect(section('forces')!.textContent).not.toMatch(/\d/);
  });

  it('une jauge ne descend jamais de plus d’un cran sous le meilleur niveau montré', async () => {
    const { p } = fiveSeen();
    // Les niveaux du moment : 2, 2, 5, 1 ; les meilleurs : 5, 2, 3, 0.
    p.skills = { ecoute: '1100', lecture: '1100', ecriture: '11111', parole: '0000' };
    p.bestSkills = { ecoute: 5, lecture: 2, ecriture: 3, parole: 0 };
    await open(p);
    expect(rows().map(filled)).toEqual([4, 2, 5, 1]);
    expect(rows().map((r) => r.querySelector('.force-mot')!.textContent)).toEqual([
      'Très bien',
      'Ça vient',
      'Excellent',
      'Ça commence',
    ]);
    expect(rows()[0].querySelector('.jauge')!.getAttribute('aria-label')).toBe(T.progress.gauge(T.progress.skills.ecoute, 'Très bien'));
  });

  it('micro coupé dans les réglages : « Parler » dit « Désactivé dans les réglages », sans jauge', async () => {
    const { p } = fiveSeen();
    p.settings.speakCards = false;
    p.skills.parole = '1111';
    await open(p);
    const speak = rows()[3];
    expect(speak.querySelector('.force-mot')!.textContent).toBe(T.progress.speakOff);
    expect(T.progress.speakOff).toBe('Désactivé dans les réglages');
    expect(speak.querySelector('.jauge')).toBeNull();
    expect(rows()[0].querySelector('.jauge')).not.toBeNull();
  });
});

describe('Progrès : mes mots à revoir encore', () => {
  it('absente quand aucun mot ne résiste', async () => {
    const { p } = fiveSeen();
    p.items[program[0].id] = state(1, 1);
    await open(p);
    expect(section('revoir')).toBeNull();
    expect(buttonByText(T.progress.reviewNow)).toBeUndefined();
  });

  it('au plus 10 mots, ceux qui ont résisté le plus d’abord, chacun avec son bouton d’écoute', async () => {
    const p = emptyProgress();
    const hard = program.slice(0, 12);
    hard.forEach((it, i) => (p.items[it.id] = state(1, 2 + (i % 4))));
    await open(p);
    const lines = [...section('revoir')!.querySelectorAll('.nouveaute')];
    expect(lines).toHaveLength(10);
    const expected = hard
      .map((it, i) => ({ it, i, misses: 2 + (i % 4) }))
      .sort((a, b) => b.misses - a.misses || a.i - b.i)
      .slice(0, 10)
      .map((x) => x.it.en);
    expect(lines.map((l) => l.querySelector('.nouveaute-en')!.textContent)).toEqual(expected);
    // Plus de 10 mots : une phrase douce sous la liste.
    expect(T.progress.difficultMore).toBe('et quelques autres, que tu retrouveras au fil des séances');
    const more = section('revoir')!.querySelector('.revoir-plus')!;
    expect(more.textContent).toBe(T.progress.difficultMore);
    expect(more.compareDocumentPosition(section('revoir')!.querySelector('ul.nouveautes')!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    const listen = lines[0].querySelector<HTMLButtonElement>('button')!;
    expect(listen.getAttribute('aria-label')).toBe(T.progress.listenTo(expected[0]));
    listen.click();
    expect(voice.spoken()).toEqual([expected[0]]);
  });

  it('10 mots ou moins : pas de phrase sous la liste', async () => {
    const p = emptyProgress();
    program.slice(0, 10).forEach((it) => (p.items[it.id] = state(1, 2)));
    await open(p);
    expect(section('revoir')!.querySelectorAll('.nouveaute')).toHaveLength(10);
    expect(section('revoir')!.querySelector('.revoir-plus')).toBeNull();
  });

  it('« Les revoir maintenant » ouvre une courte séance rien que pour eux (planDifficult)', async () => {
    const { p } = fiveSeen();
    const hard = [program[0], program[1]];
    for (const it of hard) p.items[it.id] = state(1, 3);
    const app = await open(p);
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    const b = buttonByText(T.progress.reviewNow)!;
    expect(b.classList.contains('bouton-principal')).toBe(true);
    b.click();
    const screen = go.mock.calls[0][0];
    if (screen.name !== 'session') throw new Error('pas de séance');
    expect(screen.plan.kind).toBe('extra');
    const expected = planDifficult(app.progress, seeded(1));
    expect(new Set(screen.plan.cards.map((c) => c.item.id))).toEqual(new Set(expected.cards.map((c) => c.item.id)));
    expect(new Set(screen.plan.cards.map((c) => c.item.id))).toEqual(new Set(hard.map((it) => it.id)));
  });

  it('jouée au bout : la journée n’est pas comptée comme faite, et « Continuer » propose la séance du jour', async () => {
    const p = emptyProgress();
    const done = lessons[0];
    p.lessonsDone = [done.id];
    for (const it of done.items) p.items[it.id] = state(2);
    p.items[done.items[0].id] = state(1, 3);
    p.items[done.items[1].id] = state(1, 2);
    const app = await open(p);
    buttonByText(T.progress.reviewNow)!.click();
    await flush();
    await playSessionToEnd(root);
    expect(root.querySelector('.ecran.fin')).not.toBeNull();
    const saved = await loadProgress(store);
    expect(saved.lastDailyDone).toBeNull();
    const go = vi.spyOn(app, 'go').mockImplementation(() => {});
    buttonByText(T.done.continue)!.click();
    const screen = go.mock.calls[0][0];
    if (screen.name !== 'session') throw new Error('pas de séance');
    expect(screen.plan.kind).toBe('daily');
  }, 30_000);
});

describe('Progrès : mon mois', () => {
  const cells = (): HTMLElement[] => [...section('mois')!.querySelectorAll<HTMLElement>('.jour')];
  const dayCell = (d: number): HTMLElement => cells().find((c) => c.textContent === String(d))!;

  it('le mois en cours en grille de 7 colonnes qui commence le lundi, les jours venus marqués et nommés', async () => {
    const { p } = fiveSeen();
    p.daysVisited = ['2026-11-30', '2026-12-01', '2026-12-03'];
    clock = new Date(2026, 11, 3, 9, 0, 0);
    await open(p);
    const s = section('mois')!;
    expect(s.querySelector('.mois-nom')!.textContent).toBe('Décembre 2026');
    expect([...s.querySelectorAll('.mois-entete span')].map((x) => x.textContent)).toEqual(['L', 'M', 'M', 'J', 'V', 'S', 'D']);
    expect(s.querySelector('.mois-entete')!.getAttribute('aria-hidden')).toBe('true');
    const grid = s.querySelector('.mois-grille')!;
    expect(grid.getAttribute('aria-label')).toBe('Décembre 2026');
    // Le 1er décembre 2026 est un mardi : une case vide avant lui.
    expect(grid.children[0].classList.contains('jour-vide')).toBe(true);
    expect(grid.children[1].textContent).toBe('1');
    expect(cells()).toHaveLength(31);
    const visited = cells().filter((c) => c.classList.contains('jour-venu'));
    expect(visited.map((c) => c.textContent)).toEqual(['1', '3']);
    expect(dayCell(3).getAttribute('aria-label')).toBe('3 décembre, venue');
    expect(T.progress.dayVisited(3, 11)).toBe('3 décembre, venue');
    expect(dayCell(2).getAttribute('aria-label')).toBe('2 décembre');
    // Aujourd'hui entouré ; les jours à venir adoucis ; aucun jour passé marqué autrement.
    expect(cells().filter((c) => c.classList.contains('jour-aujourdhui')).map((c) => c.textContent)).toEqual(['3']);
    expect(cells().filter((c) => c.classList.contains('jour-futur'))).toHaveLength(28);
    expect(dayCell(2).className).toBe('jour');
    expect(s.querySelector('.mois-venue')!.textContent).toBe(T.progress.visits(2));
    expect(T.progress.visits(2)).toBe('Tu es venue 2 jours ce mois-ci');
    expect(T.progress.visits(1)).toBe('Tu es venue 1 jour ce mois-ci');
  });

  it('aucune venue ce mois-ci : la phrase est absente, la grille reste', async () => {
    const { p } = fiveSeen();
    p.daysVisited = ['2026-11-20'];
    await open(p);
    expect(section('mois')!.querySelector('.mois-venue')).toBeNull();
    expect(cells()).toHaveLength(31);
    expect(cells().filter((c) => c.classList.contains('jour-venu'))).toHaveLength(0);
  });

  it('un mois qui commence un lundi n’a pas de case vide ; février a 28 jours', async () => {
    clock = new Date(2026, 5, 10, 9, 0, 0);
    await open(fiveSeen().p);
    expect(section('mois')!.querySelector('.mois-nom')!.textContent).toBe('Juin 2026');
    expect(section('mois')!.querySelector('.jour-vide')).toBeNull();
    expect(cells()).toHaveLength(30);

    document.body.innerHTML = '<div id="app"></div>';
    root = document.getElementById('app')!;
    store = memoryStore();
    clock = new Date(2026, 1, 28, 9, 0, 0);
    await open(fiveSeen().p);
    expect(section('mois')!.querySelector('.mois-nom')!.textContent).toBe('Février 2026');
    expect(cells()).toHaveLength(28);
    // Le 1er février 2026 est un dimanche : six cases vides.
    expect(section('mois')!.querySelectorAll('.jour-vide')).toHaveLength(6);
  });

  it('les noms des mois viennent des textes de l’appli', () => {
    expect(T.progress.months).toEqual([
      'janvier',
      'février',
      'mars',
      'avril',
      'mai',
      'juin',
      'juillet',
      'août',
      'septembre',
      'octobre',
      'novembre',
      'décembre',
    ]);
    expect(T.progress.monthTitle(0, 2027)).toBe('Janvier 2027');
    // L'année est toujours donnée : aucune année par défaut écrite en dur.
    expect(T.progress.monthTitle.length).toBe(2);
  });
});

describe('Progrès : tous mes mots', () => {
  it('repliés derrière « Voir tous mes mots (N) », qui les ouvre sur place', async () => {
    const { p, first, second } = fiveSeen();
    await open(p);
    const toggle = section('mots')!.querySelector<HTMLButtonElement>('.voir-mots')!;
    expect(toggle.textContent).toBe(T.progress.showAll(5));
    expect(T.progress.showAll(5)).toBe('Voir tous mes mots (5)');
    expect(toggle.classList.contains('bouton-secondaire')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const list = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(list.hidden).toBe(true);
    toggle.click();
    expect(list.hidden).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe(T.progress.hideAll);
    expect(list.querySelectorAll('.nouveaute')).toHaveLength(first.length + second.length);
    toggle.click();
    expect(list.hidden).toBe(true);
  });

  it('affiche les éléments vus dans l’ordre du programme, sous leur thème et leur leçon', async () => {
    const { p, a, first, second } = fiveSeen();
    await open(p);
    showAll();
    const lines = [...section('mots')!.querySelectorAll('.nouveaute')];
    const expected = [...first, ...second];
    expect(lines.map((l) => l.querySelector('.nouveaute-en')!.textContent)).toEqual(expected.map((i) => i.en));
    expect(lines.map((l) => l.querySelector('.aide')!.textContent)).toEqual(expected.map((i) => fr(i.fr)));

    const theme = THEMES.find((t) => t.lessons.some((l) => l.id === a.id))!;
    const themeSection = root.querySelector(`[data-theme="${theme.id}"]`)!;
    expect(themeSection.querySelector('h2')!.textContent).toBe(fr(theme.title));
    const titles = [...root.querySelectorAll('h3')].map((h) => h.textContent);
    const lessonTitles = [...new Set(expected.map((i) => lessons.find((l) => l.items.includes(i))!.title))];
    expect(titles).toEqual(lessonTitles.map(fr));
    expect(themeSection.querySelector('h2.sous-titre')).not.toBeNull();
    expect(themeSection.querySelector('h3')!.textContent).toBe(fr(a.title));
  });

  it('ne montre que les thèmes et leçons qui ont un élément vu, sans niveau ni note', async () => {
    const { p, first, second } = fiveSeen();
    await open(p);
    showAll();
    const seenThemes = new Set(
      THEMES.filter((t) => t.lessons.some((l) => l.items.some((i) => i.id in p.items))).map((t) => t.id),
    );
    expect([...root.querySelectorAll('section[data-theme]')].map((s) => (s as HTMLElement).dataset.theme)).toEqual(
      THEMES.filter((t) => seenThemes.has(t.id)).map((t) => t.id),
    );
    expect(section('mots')!.querySelectorAll('.nouveaute')).toHaveLength(first.length + second.length);
    expect(root.querySelector('.bouton-principal')).toBeNull();
    expect(root.textContent).not.toContain(T.progress.empty);
    expect(root.querySelector('input, select')).toBeNull();
  });

  it('un appui sur écouter dit l’anglais, à la vitesse réglée', async () => {
    const { p, first } = fiveSeen();
    p.settings.slowVoice = true;
    await open(p);
    showAll();
    const line = section('mots')!.querySelectorAll('.nouveaute')[1];
    const listen = line.querySelector<HTMLButtonElement>('button')!;
    expect(listen.getAttribute('aria-label')).toBe(T.progress.listenTo(first[1].en));
    listen.click();
    expect(voice.calls.filter((c) => c.method === 'speak')).toEqual([{ method: 'speak', text: first[1].en, slow: true }]);
  });

  it('deux cents lignes s’ouvrent sans souci', async () => {
    const p = emptyProgress();
    const many: Item[] = program.slice(0, 200);
    for (const it of many) p.items[it.id] = state(2);
    await open(p);
    expect(section('mots')!.querySelector('.voir-mots')!.textContent).toBe(T.progress.showAll(200));
    showAll();
    expect(section('mots')!.querySelectorAll('.nouveaute')).toHaveLength(200);
  });
});

describe('Progrès : la feuille de style', () => {
  const css = readFileSync(join(process.cwd(), 'src', 'ui', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel: string): string => {
    const found = new RegExp(`(^|\\n)${sel}\\s*\\{([^}]*)\\}`).exec(css);
    if (!found) throw new Error(`pas de règle ${sel}`);
    return found[2];
  };

  it('la grille du mois : 7 colonnes d’au moins 36 px qui tiennent dans 320 px au texte le plus grand', () => {
    const grid = rule('\\.mois-grille');
    expect(grid).toMatch(/grid-template-columns:\s*repeat\(7, minmax\(36px, 1fr\)\)/);
    const gap = Number(/gap:\s*(\d+)px/.exec(grid)![1]);
    // 320 px moins les marges de l'écran (1rem de chaque côté, 27 px au texte très grand).
    expect(7 * 36 + 6 * gap).toBeLessThanOrEqual(320 - 2 * 27);
    expect(rule('\\.jour')).toMatch(/min-height:\s*36px/);
    expect(rule('\\.mois-entete')).toMatch(/grid-template-columns:\s*repeat\(7, minmax\(36px, 1fr\)\)/);
  });

  it('jours venus en couleur d’accent, aujourd’hui entouré, jours à venir adoucis', () => {
    expect(rule('\\.jour-venu')).toMatch(/background:\s*var\(--accent\)/);
    expect(rule('\\.jour-venu')).toMatch(/color:\s*var\(--sur-accent\)/);
    expect(rule('\\.jour-aujourdhui')).toMatch(/border-color:\s*var\(--texte\)/);
    expect(rule('\\.jour-futur')).toMatch(/color:\s*var\(--texte-doux\)/);
  });

  it('les crans de la jauge : pleins d’accent, vides seulement bordés, jamais d’ambre', () => {
    expect(rule('\\.cran')).toMatch(/border:[^;]*var\(--contour\)/);
    expect(rule('\\.cran-plein')).toMatch(/background:\s*var\(--accent\)/);
    const progress = css.slice(css.indexOf('.progres'));
    expect(progress).not.toMatch(/--faux-/);
  });
});

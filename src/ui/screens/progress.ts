// L'écran « Progrès » : pour elle, où elle en est, ce qui lui réussit, ce qui résiste encore, et de quoi s'y remettre.
// Jamais de note, de pourcentage ni de rouge : des mots simples, des jauges qui ne descendent jamais de plus d'un cran
// sous le meilleur niveau déjà montré.
import { allLessons, THEMES } from '../../content';
import { DIALOGUES } from '../../content/dialogues';
import type { Item, Lesson, Theme } from '../../content/types';
import type { Day } from '../../core/dates';
import { planDaily, planDifficult } from '../../core/session';
import { isDifficult, skillLevel, SKILLS, type Skill } from '../../core/skills';
import type { App, ScreenOf } from '../app';
import { wordLine } from '../cards/parts';
import { button, el, fr } from '../dom';
import { icon, type IconName } from '../icons';
import { tabBar } from '../tabs';
import { T } from '../texts';

/** Au plus autant de mots montrés dans « Mes mots à revoir encore » (la séance pour les revoir en prend autant). */
const DIFFICULT_SHOWN = 10;

const SKILL_ICONS: Record<Skill, IconName> = { ecoute: 'sound', lecture: 'book', ecriture: 'letters', parole: 'mic' };

/** Un bloc de l'écran : son titre, puis son contenu. `name` le repère (data-section). */
function block(name: string, title: string, children: (Node | null | false)[]): HTMLElement {
  return el('section', { class: 'progres-bloc', attrs: { 'data-section': name } }, [
    el('h2', { class: 'sous-titre', text: title }),
    ...children,
  ]);
}

function tile(value: number, label: string): HTMLElement {
  return el('div', { class: 'tuile' }, [
    el('p', { class: 'tuile-nombre', text: String(value) }),
    el('p', { class: 'tuile-nom', text: label }),
  ]);
}

/** Où j'en suis : les mots appris, puis bien retenus (niveau 4 ou 5), en cours, à revoir encore ; les scènes jouées. */
function whereBlock(app: App, seen: Item[]): HTMLElement {
  const p = app.progress;
  const difficult = seen.filter((item) => isDifficult(p.items[item.id])).length;
  const good = seen.filter((item) => !isDifficult(p.items[item.id]) && p.items[item.id].level >= 4).length;
  const current = seen.length - difficult - good;
  const played = DIALOGUES.filter((d) => p.dialoguesDone.includes(d.id)).length;
  return block('ou', T.progress.where, [
    el('p', { class: 'texte', text: T.home.learned(seen.length) }),
    el('div', { class: 'tuiles' }, [
      tile(good, T.progress.goodLabel(good)),
      tile(current, T.progress.currentLabel),
      tile(difficult, T.progress.difficultLabel),
    ]),
    el('p', { class: 'aide', text: T.progress.scenes(played, DIALOGUES.length) }),
  ]);
}

/** Une jauge de 5 crans, remplie selon le niveau ; le lecteur d'écran lit le nom et le mot. */
function gauge(label: string, level: number, word: string): HTMLElement {
  const steps = [1, 2, 3, 4, 5].map((k) => el('span', { class: k <= level ? 'cran cran-plein' : 'cran' }));
  return el('div', { class: 'jauge', attrs: { role: 'img', 'aria-label': T.progress.gauge(label, word) } }, steps);
}

/** Mes points forts : une ligne par compétence, une jauge et un mot simple (rien d'essayé : « Pas encore essayé »). */
function strengthsBlock(app: App): HTMLElement {
  const p = app.progress;
  const rows = SKILLS.map((skill) => {
    const label = T.progress.skills[skill];
    const off = skill === 'parole' && !p.settings.speakCards;
    // Un mauvais jour ne fait pas reculer de plus d'un cran ce qu'elle a déjà vu.
    const level = Math.max(skillLevel(p.skills[skill]), p.bestSkills[skill] - 1);
    const word = off ? T.progress.speakOff : T.progress.levels[level];
    return el('li', { class: 'force', attrs: { 'data-competence': skill } }, [
      el('p', { class: 'force-nom' }, [icon(SKILL_ICONS[skill]), el('span', { text: label })]),
      !off && gauge(label, level, word),
      el('p', { class: 'force-mot', text: word }),
    ]);
  });
  return block('forces', T.progress.strengths, [el('ul', { class: 'forces carte' }, rows)]);
}

/** Mes mots à revoir encore : ceux qui ont le plus résisté d'abord, et de quoi les revoir tout de suite. */
function difficultBlock(app: App, seen: Item[]): HTMLElement | null {
  const p = app.progress;
  const all = seen
    .map((item, order) => ({ item, order, misses: p.items[item.id].misses }))
    .filter((x) => isDifficult(p.items[x.item.id]))
    .sort((a, b) => b.misses - a.misses || a.order - b.order);
  const hard = all.slice(0, DIFFICULT_SHOWN).map((x) => x.item);
  if (hard.length === 0) return null;
  return block('revoir', T.progress.difficult, [
    el('p', { class: 'aide', text: T.progress.difficultHint }),
    el('div', { class: 'carte' }, [
      el('ul', { class: 'nouveautes' }, hard.map((item) => wordLine(app, item, T.progress.listenTo(item.en)))),
      // Les autres mots qui résistent ne sont pas listés : une phrase douce le dit.
      all.length > DIFFICULT_SHOWN && el('p', { class: 'aide revoir-plus', text: T.progress.difficultMore }),
    ]),
    button(
      { class: 'bouton bouton-principal' },
      () => {
        void app.voice.stop();
        app.go({ name: 'session', plan: planDifficult(app.progress, app.rng) });
      },
      [icon('play'), el('span', { class: 'bouton-titre', text: T.progress.reviewNow })],
    ),
  ]);
}

/** Le jour de la semaine du 1er du mois, le lundi valant 0 ; et le nombre de jours du mois (sans l'heure du téléphone). */
function monthShape(year: number, month: number): { offset: number; days: number } {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return { offset: (first + 6) % 7, days: new Date(Date.UTC(year, month + 1, 0)).getUTCDate() };
}

/** Mon mois : la grille du mois en cours, du lundi au dimanche ; les jours venus pleins, aujourd'hui entouré. */
function monthBlock(app: App, today: Day): HTMLElement {
  const [year, month, todayDate] = today.split('-').map(Number);
  const prefix = today.slice(0, 8);
  const visited = new Set(
    app.progress.daysVisited.filter((d) => d.startsWith(prefix)).map((d) => Number(d.slice(8, 10))),
  );
  const { offset, days } = monthShape(year, month - 1);
  const title = T.progress.monthTitle(month - 1, year);

  const cells: HTMLElement[] = [];
  for (let k = 0; k < offset; k++) cells.push(el('span', { class: 'jour-vide', attrs: { 'aria-hidden': 'true' } }));
  for (let d = 1; d <= days; d++) {
    const came = visited.has(d);
    const classes = ['jour', came && 'jour-venu', d === todayDate && 'jour-aujourdhui', d > todayDate && 'jour-futur'];
    cells.push(
      el('span', {
        class: classes.filter((c): c is string => typeof c === 'string').join(' '),
        text: String(d),
        attrs: { role: 'img', 'aria-label': came ? T.progress.dayVisited(d, month - 1) : T.progress.day(d, month - 1) },
      }),
    );
  }
  return block('mois', T.progress.month, [
    el('p', { class: 'mois-nom aide', text: title }),
    visited.size > 0 && el('p', { class: 'mois-venue texte', text: T.progress.visits(visited.size) }),
    el(
      'div',
      { class: 'mois-entete', attrs: { 'aria-hidden': 'true' } },
      T.progress.weekdays.map((w) => el('span', { text: w })),
    ),
    el('div', { class: 'mois-grille', attrs: { role: 'group', 'aria-label': title } }, cells),
  ]);
}

function lessonBlock(app: App, lesson: Lesson): HTMLElement | null {
  const seen = lesson.items.filter((item) => item.id in app.progress.items);
  if (seen.length === 0) return null;
  return el('div', { class: 'mots-lecon-bloc' }, [
    el('h3', { class: 'mots-lecon', text: fr(lesson.title) }),
    el('ul', { class: 'nouveautes' }, seen.map((item) => wordLine(app, item, T.progress.listenTo(item.en)))),
  ]);
}

function themeSection(app: App, theme: Theme): HTMLElement | null {
  const blocks = theme.lessons.map((l) => lessonBlock(app, l)).filter((b): b is HTMLElement => b !== null);
  if (blocks.length === 0) return null;
  return el('section', { class: 'carte theme', attrs: { 'data-theme': theme.id } }, [
    el('h2', { class: 'sous-titre', text: fr(theme.title) }),
    ...blocks,
  ]);
}

/** Tous mes mots, par thème puis par leçon, repliés derrière un bouton qui les ouvre sur place. */
function allWordsBlock(app: App, count: number): HTMLElement {
  const list = el(
    'div',
    { class: 'tous-mes-mots', attrs: { id: 'tous-mes-mots' } },
    THEMES.map((t) => themeSection(app, t)),
  );
  list.hidden = true;
  const toggle = button(
    {
      class: 'bouton bouton-secondaire voir-mots',
      text: T.progress.showAll(count),
      attrs: { 'aria-expanded': 'false', 'aria-controls': 'tous-mes-mots' },
    },
    () => {
      list.hidden = !list.hidden;
      toggle.setAttribute('aria-expanded', String(!list.hidden));
      toggle.textContent = list.hidden ? T.progress.showAll(count) : T.progress.hideAll;
    },
  );
  return block('mots', T.progress.allWords, [toggle, list]);
}

/** Rien d'appris encore : une phrase chaleureuse et le gros bouton de l'accueil. */
function emptyState(app: App): HTMLElement[] {
  return [
    el('p', { class: 'texte', text: T.progress.empty }),
    button(
      { class: 'bouton bouton-principal' },
      () => {
        void app.voice.stop();
        app.go({ name: 'session', plan: planDaily(app.progress, app.today(), app.rng) });
      },
      [
        el('span', { class: 'bouton-titre', text: T.home.start }),
        el('span', { class: 'bouton-aide', text: T.home.startHint }),
      ],
    ),
  ];
}

export function render(app: App, root: HTMLElement, _screen: ScreenOf<'progress'>): void {
  app.onBack = () => {
    void app.voice.stop();
    app.go({ name: 'home' });
  };

  // Seuls les éléments du programme comptent, dans son ordre.
  const seen = allLessons()
    .flatMap((l) => l.items)
    .filter((item) => app.progress.items[item.id] !== undefined);

  const content =
    seen.length === 0
      ? emptyState(app)
      : [
          whereBlock(app, seen),
          strengthsBlock(app),
          difficultBlock(app, seen),
          monthBlock(app, app.today()),
          allWordsBlock(app, seen.length),
        ];

  root.append(
    el('main', { class: 'ecran progres avec-onglets' }, [el('h1', { class: 'titre', text: T.progress.title }), ...content]),
    tabBar(app, 'progress'),
  );
}

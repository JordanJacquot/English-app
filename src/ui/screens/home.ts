import { daysCount, learnedCount } from '../../core/progress';
import { planDaily, previewDaily, type DailyPreview } from '../../core/session';
import type { App, ScreenOf } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { tabBar } from '../tabs';
import { T } from '../texts';

/** Le bouton jour / nuit : la lune en mode jour, le soleil en mode nuit. Il enregistre le choix. */
function themeButton(app: App): HTMLButtonElement {
  const toggle = button({ class: 'bouton-rond bouton-theme' }, () => {
    const theme = app.progress.settings.theme === 'jour' ? 'nuit' : 'jour';
    // Un enregistrement qui échoue est seulement noté : le thème reste appliqué pour cette fois.
    app.save({ ...app.progress, settings: { ...app.progress.settings, theme } }).catch((e: unknown) => console.warn(e));
    draw();
  });
  function draw(): void {
    const night = app.progress.settings.theme === 'nuit';
    toggle.setAttribute('aria-label', night ? T.home.toDay : T.home.toNight);
    toggle.replaceChildren(icon(night ? 'sun' : 'moon'));
  }
  draw();
  return toggle;
}

/**
 * La grande carte de la séance du jour : ce qu'elle contient (les nombres, puis une scène à écouter et un jeu quand
 * il y en a, avec une petite icône), puis « Commencer » ou « Continuer ». Sans voix anglaise, les nombres restent ceux
 * de la séance avec voix (l'annonce ne sait composer que celle-là) : une nouveauté de plus ou de moins, rarement.
 */
function todayCard(app: App, preview: DailyPreview, doneToday: boolean): HTMLElement {
  const lines =
    preview.kind === 'review'
      ? [T.home.reviewAll]
      : [preview.fresh > 0 && T.home.fresh(preview.fresh), preview.review > 0 && T.home.toReview(preview.review)].filter(
          (t): t is string => typeof t === 'string',
        );
  const extra = (name: 'bubble' | 'memory', text: string): HTMLElement =>
    el('p', { class: 'seance-extra' }, [icon(name), el('span', { text })]);
  const extras = [preview.scene && extra('bubble', T.home.withScene), preview.game && extra('memory', T.home.withGame)];

  return el('section', { class: 'carte-accent seance-du-jour' }, [
    el('div', { class: 'carte-accent-haut' }, [
      el('h2', { class: 'surtitre', text: T.home.today }),
      el('span', { class: 'pastille', attrs: { 'aria-hidden': 'true' } }),
    ]),
    ...lines.map((text, i) => el('p', { class: i === 0 ? 'seance-grand' : 'seance-detail', text })),
    ...extras,
    doneToday && el('p', { class: 'bravo-du-jour' }, [icon('check'), el('span', { text: T.home.doneToday })]),
    button(
      { class: 'bouton bouton-principal' },
      () => app.go({ name: 'session', plan: planDaily(app.progress, app.today(), app.rng) }),
      [icon(doneToday ? 'arrow' : 'play'), el('span', { class: 'bouton-titre', text: doneToday ? T.home.continue : T.home.start })],
    ),
  ]);
}

function tile(value: number, label: string, extra = ''): HTMLElement {
  return el('div', { class: `tuile ${extra}`.trim() }, [
    el('p', { class: 'tuile-nombre', text: String(value) }),
    el('p', { class: 'tuile-nom', text: label }),
  ]);
}

/** La leçon en cours : son titre, son rang dans le programme, et ce qui en est déjà vu. */
function lessonCard(preview: DailyPreview): HTMLElement | null {
  if (!preview.lesson) return null;
  const percent = preview.lessonSize > 0 ? Math.round((preview.lessonSeen / preview.lessonSize) * 100) : 0;
  const fill = el('div');
  fill.style.width = `${percent}%`;
  return el('section', { class: 'carte-lecon' }, [
    el('div', { class: 'carte-lecon-haut' }, [
      el('h2', { class: 'surtitre', text: T.home.lesson }),
      el('p', { class: 'aide', text: T.home.lessonOf(preview.lessonIndex, preview.lessonCount) }),
    ]),
    el('p', { class: 'carte-lecon-titre', text: fr(preview.lesson.title) }),
    el(
      'div',
      {
        class: 'barre',
        attrs: {
          role: 'progressbar',
          'aria-label': T.home.lessonProgress,
          'aria-valuemin': '0',
          'aria-valuemax': '100',
          'aria-valuenow': String(percent),
        },
      },
      [fill],
    ),
  ]);
}

export function render(app: App, root: HTMLElement, _screen: ScreenOf<'home'>): void {
  const p = app.progress;
  const learned = learnedCount(p);
  const days = daysCount(p);
  const doneToday = p.lastDailyDone === app.today();
  const preview = previewDaily(p, app.today());

  const tiles = [
    learned > 0 && tile(learned, T.home.learnedLabel(learned)),
    days > 0 && tile(days, T.home.daysLabel(days), 'tuile-touche'),
  ].filter((t): t is HTMLElement => t !== false);

  // Avis calme, seulement quand le téléphone a répondu qu'il n'a pas de voix anglaise.
  const noVoice =
    app.hasVoice === false &&
    el('section', { class: 'carte aide-voix avis-son' }, [
      el('p', { class: 'texte', text: T.home.noVoice }),
      button({ class: 'bouton bouton-secondaire', text: T.home.installVoice }, () => app.voice.openVoiceSetup()),
    ]);

  root.append(
    el('main', { class: 'ecran accueil avec-onglets' }, [
      el('header', { class: 'accueil-haut' }, [
        el('div', { class: 'salut' }, [
          el('p', { class: 'salut-petit', text: T.home.hello }),
          el('h1', { class: 'titre', text: T.home.ready }),
        ]),
        themeButton(app),
      ]),
      noVoice,
      todayCard(app, preview, doneToday),
      tiles.length > 0 && el('div', { class: 'tuiles' }, tiles),
      lessonCard(preview),
    ]),
    tabBar(app, 'home'),
  );
}

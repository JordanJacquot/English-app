import { THEMES } from '../../content';
import type { Lesson, Theme } from '../../content/types';
import { learnedCount } from '../../core/progress';
import { planDaily } from '../../core/session';
import type { App, ScreenOf } from '../app';
import { wordLine } from '../cards/parts';
import { button, el, fr } from '../dom';
import { T } from '../texts';

function lessonBlock(app: App, lesson: Lesson): HTMLElement | null {
  const seen = lesson.items.filter((item) => item.id in app.progress.items);
  if (seen.length === 0) return null;
  return el('div', { class: 'mots-lecon-bloc' }, [
    el('h3', { class: 'mots-lecon', text: fr(lesson.title) }),
    el('ul', { class: 'nouveautes' }, seen.map((item) => wordLine(app, item, T.words.listenTo(item.en)))),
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

/** Tous les mots déjà vus, par thème puis par leçon, dans l'ordre du programme. Ni niveau ni note. */
export function render(app: App, root: HTMLElement, _screen: ScreenOf<'words'>): void {
  const goBack = () => {
    void app.voice.stop();
    app.go({ name: 'home' });
  };
  app.onBack = goBack;

  const sections = THEMES.map((t) => themeSection(app, t)).filter((s): s is HTMLElement => s !== null);
  const learned = learnedCount(app.progress);

  root.append(
    el('main', { class: 'ecran mots' }, [
      button({ class: 'bouton bouton-secondaire', text: T.common.back }, goBack),
      el('h1', { class: 'titre', text: T.words.title }),
      sections.length > 0 && learned > 0 && el('p', { class: 'aide', text: T.home.learned(learned) }),
      ...sections,
      sections.length === 0 && el('p', { class: 'texte', text: T.words.empty }),
      sections.length === 0 &&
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
    ]),
  );
}

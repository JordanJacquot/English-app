import { allLessons, THEMES } from '../../content';
import { conversationsAfter } from '../../content/dialogues';
import type { Dialogue } from '../../content/dialogues/types';
import type { Lesson, Theme } from '../../content/types';
import { currentLesson, planLesson } from '../../core/session';
import type { App, ScreenOf } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { tabBar } from '../tabs';
import { T } from '../texts';

type State = 'faite' | 'en-cours' | 'a-venir';

/** Une leçon : faite seulement si elle est dans lessonsDone, en cours si c'est la leçon courante, sinon à venir. */
function stateOf(app: App, lesson: Lesson, current: Lesson | null): State {
  if (app.progress.lessonsDone.includes(lesson.id)) return 'faite';
  if (current?.id === lesson.id) return 'en-cours';
  return 'a-venir';
}

function lessonRow(app: App, lesson: Lesson, state: State): HTMLElement {
  const open = () => app.go({ name: 'session', plan: planLesson(app.progress, lesson.id, app.rng) });
  const label =
    state === 'faite' ? T.more.stateDone : state === 'en-cours' ? T.more.stateCurrent : T.more.soon;
  // Le rang de la leçon dans tout le programme, à partir de 1 ; une leçon faite montre une coche à la place.
  const rank = allLessons().findIndex((l) => l.id === lesson.id) + 1;

  return el('li', { class: `lecon lecon-${state}`, attrs: { 'data-lecon': lesson.id, 'data-etat': state } }, [
    el('div', { class: 'lecon-haut' }, [
      el('span', { class: 'lecon-pastille', attrs: { 'aria-hidden': 'true' } }, [
        state === 'faite' ? icon('check') : el('span', { text: String(rank) }),
      ]),
      el('div', { class: 'lecon-textes' }, [
        el('p', { class: 'lecon-titre', text: fr(lesson.title) }),
        el('p', { class: 'lecon-etat', text: label }),
      ]),
    ]),
    state === 'faite' && button({ class: 'bouton bouton-secondaire', text: T.more.redo }, open),
    state === 'en-cours' && button({ class: 'bouton bouton-principal lecon-bouton', text: T.more.doIt }, open),
  ]);
}

type DialogueState = 'a-venir' | 'ouverte' | 'faite';

/**
 * Une petite conversation, juste après la leçon qui l'ouvre : « Bientôt » tant que cette leçon n'est pas faite,
 * « Jouer » ensuite, une coche, « Faite » et « Rejouer » une fois jouée.
 */
function dialogueRow(app: App, dialogue: Dialogue): HTMLElement {
  const p = app.progress;
  const state: DialogueState = p.dialoguesDone.includes(dialogue.id)
    ? 'faite'
    : p.lessonsDone.includes(dialogue.afterLesson)
      ? 'ouverte'
      : 'a-venir';
  const open = () => app.go({ name: 'dialogue', id: dialogue.id });
  const stateClass = state === 'faite' ? 'lecon-faite' : state === 'a-venir' ? 'lecon-a-venir' : 'conversation-ouverte';

  return el(
    'li',
    { class: `lecon conversation-ligne ${stateClass}`, attrs: { 'data-conversation': dialogue.id, 'data-etat': state } },
    [
      el('div', { class: 'lecon-haut' }, [
        el('span', { class: 'lecon-pastille', attrs: { 'aria-hidden': 'true' } }, [icon('bubble')]),
        el('div', { class: 'lecon-textes' }, [
          el('p', { class: 'conversation-mot', text: T.more.conversation }),
          el('p', { class: 'lecon-titre', text: fr(dialogue.title) }),
          state === 'a-venir' && el('p', { class: 'lecon-etat', text: T.more.soon }),
          state === 'faite' &&
            el('p', { class: 'lecon-etat' }, [icon('check'), el('span', { text: T.more.stateDone })]),
        ]),
      ]),
      state === 'ouverte' && button({ class: 'bouton bouton-secondaire', text: T.more.play }, open),
      state === 'faite' && button({ class: 'bouton bouton-secondaire', text: T.more.replay }, open),
    ],
  );
}

function themeSection(app: App, theme: Theme, current: Lesson | null): HTMLElement {
  const states = theme.lessons.map((l) => stateOf(app, l, current));
  const doneCount = states.filter((s) => s === 'faite').length;
  return el('section', { class: 'carte theme', attrs: { 'data-theme': theme.id } }, [
    el('h2', { class: 'sous-titre', text: fr(theme.title) }),
    el('p', { class: 'aide', text: T.more.count(doneCount, theme.lessons.length) }),
    el(
      'ul',
      { class: 'lecons' },
      theme.lessons.flatMap((l, i) => [
        lessonRow(app, l, states[i]),
        ...conversationsAfter(l.id).map((d) => dialogueRow(app, d)),
      ]),
    ),
  ]);
}

/** Tout le chemin : les thèmes et leurs leçons. On lance la suivante en entier, ou on refait une leçon faite. */
export function render(app: App, root: HTMLElement, _screen: ScreenOf<'more'>): void {
  const current = currentLesson(app.progress);

  const main = el('main', { class: 'ecran plus avec-onglets' }, [
    el('h1', { class: 'titre', text: T.more.title }),
    current === null && el('p', { class: 'bravo', text: T.more.programDone }),
    ...THEMES.map((theme) => themeSection(app, theme, current)),
  ]);
  root.append(main, tabBar(app, 'more'));

  // `app.go` remonte la page juste après le rendu : on attend la fin de cet appel avant de défiler.
  if (current) {
    queueMicrotask(() => {
      const target = main.querySelector<HTMLElement>(`[data-lecon="${current.id}"]`);
      if (target?.isConnected && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'center' });
    });
  }
}

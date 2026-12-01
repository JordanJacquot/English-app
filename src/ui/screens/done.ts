import { currentLesson, planDaily, planLesson, type SessionPlan } from '../../core/session';
import type { App, ScreenOf } from '../app';
import { button, el, fr } from '../dom';
import { pick, T } from '../texts';
import { listenButton } from '../cards/parts';

/** La séance que « Continuer » ouvrirait : la leçon suivante après une leçon, sinon une séance du jour. */
function nextPlan(app: App, done: SessionPlan): SessionPlan {
  const lesson = currentLesson(app.progress);
  if (done.kind === 'lesson' && lesson) return planLesson(app.progress, lesson.id, app.rng);
  return planDaily(app.progress, app.today(), app.rng);
}

/** Fin de séance : félicitations, ce qu'elle a découvert, puis continuer ou s'arrêter là. */
export function render(app: App, root: HTMLElement, screen: ScreenOf<'done'>): void {
  const { newItems } = screen;
  const programDone = newItems.length > 0 && currentLesson(app.progress) === null;
  const following = nextPlan(app, screen.plan);

  const list =
    newItems.length > 0 &&
    el('section', { class: 'carte' }, [
      el('h2', { class: 'sous-titre', text: T.done.newToday }),
      el(
        'ul',
        { class: 'nouveautes' },
        newItems.map((item) =>
          el('li', { class: 'nouveaute' }, [
            el('div', { class: 'nouveaute-textes' }, [
              el('p', { class: 'nouveaute-en', text: item.en, attrs: { lang: 'en' } }),
              el('p', { class: 'aide', text: fr(item.fr) }),
            ]),
            listenButton(app, item.en, T.done.listenTo(item.en), true),
          ]),
        ),
      ),
    ]);

  root.append(
    el('main', { class: 'ecran fin' }, [
      el('h1', { class: 'titre', text: pick(T.done.cheers, app.rng) }),
      programDone && el('p', { class: 'bravo', text: T.done.programDone }),
      list,
      following.cards.length > 0 &&
        button({ class: 'bouton bouton-principal' }, () => app.go({ name: 'session', plan: following }), [
          el('span', { class: 'bouton-titre', text: T.done.continue }),
        ]),
      button({ class: 'bouton bouton-secondaire', text: T.done.stop }, () => app.go({ name: 'home' })),
    ]),
  );
}

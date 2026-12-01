import { currentLesson, planDaily, planLesson, type SessionPlan } from '../../core/session';
import type { App, ScreenOf } from '../app';
import { button, el } from '../dom';
import { icon } from '../icons';
import { pick, T } from '../texts';
import { wordLine } from '../cards/parts';

/** La séance que « Continuer » ouvrirait : la leçon suivante après une leçon, sinon une séance du jour. */
function nextPlan(app: App, done: SessionPlan): SessionPlan {
  const lesson = currentLesson(app.progress);
  if (done.kind === 'lesson' && lesson) return planLesson(app.progress, lesson.id, app.rng);
  return planDaily(app.progress, app.today(), app.rng);
}

/**
 * Fin de séance : félicitations, le nombre de mots découverts, leur liste, puis continuer ou s'arrêter là.
 * Pas de barre d'onglets ici : les deux boutons du bas sont les seules suites.
 */
export function render(app: App, root: HTMLElement, screen: ScreenOf<'done'>): void {
  const { newItems } = screen;
  const count = newItems.length;
  const programDone = count > 0 && currentLesson(app.progress) === null;
  const following = nextPlan(app, screen.plan);

  const list =
    count > 0 &&
    el('section', { class: 'carte' }, [
      el('h2', { class: 'sous-titre', text: T.done.newToday }),
      el(
        'ul',
        { class: 'nouveautes' },
        newItems.map((item) => wordLine(app, item, T.done.listenTo(item.en))),
      ),
    ]);

  root.append(
    el('main', { class: 'ecran fin' }, [
      el('header', { class: 'fin-haut' }, [
        el('span', { class: 'fin-medaille' }, [icon('check')]),
        el('h1', { class: 'titre titre-fin', text: pick(T.done.cheers, app.rng) }),
      ]),
      programDone && el('p', { class: 'bravo', text: T.done.programDone }),
      count > 0 &&
        el('div', { class: 'tuiles' }, [
          el('div', { class: 'tuile' }, [
            el('p', { class: 'tuile-nombre', text: String(count) }),
            el('p', { class: 'tuile-nom', text: T.done.discovered(count) }),
          ]),
        ]),
      list,
      el('div', { class: 'fin-boutons' }, [
        following.cards.length > 0 &&
          button({ class: 'bouton bouton-principal' }, () => app.go({ name: 'session', plan: following }), [
            el('span', { class: 'bouton-titre', text: T.done.continue }),
            icon('arrow'),
          ]),
        button({ class: 'bouton bouton-secondaire', text: T.done.stop }, () => app.go({ name: 'home' })),
      ]),
    ]),
  );
}

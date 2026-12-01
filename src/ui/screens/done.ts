import { allLessons } from '../../content';
import { sceneOf } from '../../content/dialogues';
import type { Dialogue } from '../../content/dialogues/types';
import type { Item } from '../../content/types';
import { currentLesson, planDaily, planLesson, type SessionPlan } from '../../core/session';
import type { App, ScreenOf } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { pick, T } from '../texts';
import { wordLine } from '../cards/parts';

/**
 * La séance que « Continuer » ouvrirait : la leçon suivante après une leçon, sinon une séance du jour (aussi après une
 * séance en plus, extra, qui ne compte jamais comme la séance du jour).
 */
function nextPlan(app: App, done: SessionPlan): SessionPlan {
  const lesson = currentLesson(app.progress);
  if (done.kind === 'lesson' && lesson) return planLesson(app.progress, lesson.id, app.rng, app.today());
  return planDaily(app.progress, app.today(), app.rng);
}

/**
 * La scène à rejouer : celle d'une leçon que cette séance vient de finir, si elle n'a pas encore été jouée en
 * conversation (toutes les leçons ont la leur). Une leçon vient d'être finie si elle est faite maintenant et que la
 * séance y a découvert un élément : avant la séance, cet élément n'était pas vu, donc la leçon n'était pas faite (une
 * leçon n'est faite que quand tous ses éléments sont vus, et un élément vu le reste). `app.progress` est déjà la
 * progression d'après la séance.
 */
function offeredDialogue(app: App, newItems: Item[]): Dialogue | null {
  const p = app.progress;
  const fresh = new Set(newItems.map((i) => i.id));
  for (const lesson of allLessons()) {
    if (!p.lessonsDone.includes(lesson.id) || !lesson.items.some((i) => fresh.has(i.id))) continue;
    const scene = sceneOf(lesson.id);
    if (scene && !p.dialoguesDone.includes(scene.id)) return scene;
  }
  return null;
}

/** La carte « Rejoue la scène » (le lieu et le titre de la scène), au-dessus des boutons du bas. */
function dialogueOffer(app: App, dialogue: Dialogue): HTMLElement {
  return el('section', { class: 'carte-accent conversation-offre' }, [
    el('div', { class: 'carte-accent-haut' }, [
      el('h2', { class: 'surtitre', text: T.done.scene }),
      el('span', { class: 'conversation-offre-icone' }, [icon('bubble')]),
    ]),
    el('p', { class: 'seance-grand', text: fr(dialogue.title) }),
    el('p', { class: 'seance-detail', text: fr(dialogue.place) }),
    button({ class: 'bouton bouton-principal' }, () => app.go({ name: 'dialogue', id: dialogue.id }), [
      icon('play'),
      el('span', { class: 'bouton-titre', text: T.done.play }),
    ]),
  ]);
}

/**
 * Fin de séance : félicitations, le nombre de mots découverts, leur liste, puis continuer ou s'arrêter là (et, quand
 * une leçon vient d'être finie et que sa scène n'a pas encore été jouée, la rejouer).
 * Pas de barre d'onglets ici : les boutons du bas sont les seules suites.
 */
export function render(app: App, root: HTMLElement, screen: ScreenOf<'done'>): void {
  const { newItems } = screen;
  const count = newItems.length;
  const programDone = count > 0 && currentLesson(app.progress) === null;
  const following = nextPlan(app, screen.plan);
  const dialogue = offeredDialogue(app, newItems);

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
        dialogue && dialogueOffer(app, dialogue),
        // Un seul bouton principal à la fois : « Jouer » quand une scène est proposée, sinon « Continuer ».
        following.cards.length > 0 &&
          button(
            { class: `bouton ${dialogue ? 'bouton-secondaire' : 'bouton-principal'}` },
            () => app.go({ name: 'session', plan: following }),
            [el('span', { class: 'bouton-titre', text: T.done.continue }), icon('arrow')],
          ),
        button({ class: 'bouton bouton-secondaire', text: T.done.stop }, () => app.go({ name: 'home' })),
      ]),
    ]),
  );
}

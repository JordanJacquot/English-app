import { daysCount, learnedCount } from '../../core/progress';
import { planDaily } from '../../core/session';
import type { App, ScreenOf } from '../app';
import { button, el } from '../dom';
import { T } from '../texts';

export function render(app: App, root: HTMLElement, _screen: ScreenOf<'home'>): void {
  const p = app.progress;
  const learned = learnedCount(p);
  const days = daysCount(p);
  const doneToday = p.lastDailyDone === app.today();

  const counters = el('div', { class: 'compteurs' }, [
    learned > 0 && el('p', { class: 'compteur', text: T.home.learned(learned) }),
    days > 0 && el('p', { class: 'compteur', text: T.home.days(days) }),
  ]);

  const start = button(
    { class: 'bouton bouton-principal' },
    () => app.go({ name: 'session', plan: planDaily(app.progress, app.today(), app.rng) }),
    [
      el('span', { class: 'bouton-titre', text: doneToday ? T.home.continue : T.home.start }),
      el('span', { class: 'bouton-aide', text: doneToday ? T.home.continueHint : T.home.startHint }),
    ],
  );

  // Avis calme, seulement quand le téléphone a répondu qu'il n'a pas de voix anglaise.
  const noVoice =
    app.hasVoice === false &&
    el('section', { class: 'carte aide-voix avis-son' }, [
      el('p', { class: 'texte', text: T.home.noVoice }),
      button({ class: 'bouton bouton-secondaire', text: T.home.installVoice }, () => app.voice.openVoiceSetup()),
    ]);

  root.append(
    el('main', { class: 'ecran accueil' }, [
      el('h1', { class: 'titre', text: T.home.hello }),
      noVoice,
      counters.childElementCount > 0 && counters,
      doneToday && el('p', { class: 'bravo', text: T.home.doneToday }),
      start,
      button({ class: 'bouton bouton-secondaire', text: T.home.more }, () => app.go({ name: 'more' })),
      el('nav', { class: 'liens' }, [
        button({ class: 'lien', text: T.home.words }, () => app.go({ name: 'words' })),
        button({ class: 'lien', text: T.home.settings }, () => app.go({ name: 'settings' })),
      ]),
    ]),
  );
}

import type { Settings } from '../../core/progress';
import type { App, ScreenOf } from '../app';
import { button, el } from '../dom';
import { icon, type IconName } from '../icons';
import { tabBar } from '../tabs';
import { T } from '../texts';

/** Un groupe de choix : un bouton par valeur, celui qui est choisi a aria-pressed="true". */
function choiceGroup<V>(
  label: string,
  options: { value: V; text: string; icon?: IconName }[],
  current: () => V,
  choose: (v: V) => Promise<void>,
): HTMLElement {
  const group = el('div', { class: 'groupe-choix', attrs: { role: 'group', 'aria-label': label } });
  const buttons = options.map((o) =>
    button({ class: 'bouton choix', ...(o.icon ? {} : { text: o.text }) }, async () => {
      try {
        await choose(o.value);
      } catch (e) {
        // L'enregistrement a échoué : le choix reste fait pour cette fois, rien à dire de plus.
        console.warn(e);
      } finally {
        refresh();
      }
    }, o.icon ? [icon(o.icon), el('span', { text: o.text })] : []),
  );
  function refresh(): void {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i].value === current())));
  }
  refresh();
  group.append(...buttons);
  return group;
}

export function render(app: App, root: HTMLElement, _screen: ScreenOf<'settings'>): void {
  const s = (): Settings => app.progress.settings;
  const set = <K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> =>
    app.save({ ...app.progress, settings: { ...app.progress.settings, [key]: value } });

  const yesNo = [
    { value: true, text: T.common.yes },
    { value: false, text: T.common.no },
  ];

  // Même effet que le bouton jour / nuit de l'accueil : `app.save` applique le thème tout de suite.
  const appearance = el('section', { class: 'carte', attrs: { 'data-reglage': 'theme' } }, [
    el('h2', { class: 'sous-titre', text: T.settings.appearance }),
    choiceGroup(
      T.settings.appearance,
      [
        { value: 'jour' as const, text: T.settings.themes.jour, icon: 'sun' as const },
        { value: 'nuit' as const, text: T.settings.themes.nuit, icon: 'moon' as const },
      ],
      () => s().theme,
      (v) => set('theme', v),
    ),
  ]);

  const sizes = el('section', { class: 'carte', attrs: { 'data-reglage': 'textSize' } }, [
    el('h2', { class: 'sous-titre', text: T.settings.textSize }),
    choiceGroup(
      T.settings.textSize,
      (['normal', 'grand', 'tres-grand'] as const).map((v) => ({ value: v, text: T.settings.sizes[v] })),
      () => s().textSize,
      (v) => set('textSize', v),
    ),
  ]);

  const slow = el('section', { class: 'carte', attrs: { 'data-reglage': 'slowVoice' } }, [
    el('h2', { class: 'sous-titre', text: T.settings.slowVoice }),
    el('p', { class: 'aide', text: T.settings.slowVoiceHint }),
    choiceGroup(T.settings.slowVoice, yesNo, () => s().slowVoice, (v) => set('slowVoice', v)),
  ]);

  const speak = el('section', { class: 'carte', attrs: { 'data-reglage': 'speakCards' } }, [
    el('h2', { class: 'sous-titre', text: T.settings.speakCards }),
    el('p', { class: 'aide', text: T.settings.speakCardsHint }),
    choiceGroup(T.settings.speakCards, yesNo, () => s().speakCards, (v) => set('speakCards', v)),
  ]);

  // Rempli seulement si la voix anglaise manque.
  const voiceHelp = el('div', { class: 'aide-voix', attrs: { 'aria-live': 'polite' } });
  const sound = el('section', { class: 'carte', attrs: { 'data-reglage': 'sound' } }, [
    button({ class: 'bouton bouton-secondaire', text: T.settings.testSound }, async () => {
      const hasVoice = await app.voice.hasEnglishVoice();
      // L'aide suit cette réponse tout de suite ; l'appli, elle, attend une confirmation avant de croire « non ».
      app.checkVoice();
      voiceHelp.replaceChildren();
      if (!hasVoice) {
        voiceHelp.append(
          el('p', { class: 'texte', text: T.settings.noVoice }),
          button({ class: 'bouton bouton-secondaire', text: T.settings.installVoice }, async () => {
            await app.voice.openVoiceSetup();
            // De retour de l'installation : la voix est peut-être là maintenant.
            if (await app.voice.hasEnglishVoice()) voiceHelp.replaceChildren();
            app.checkVoice();
          }),
        );
      }
      await app.voice.speak(T.settings.testPhrase, { slow: s().slowVoice });
    }),
    voiceHelp,
  ]);

  root.append(
    el('main', { class: 'ecran reglages avec-onglets' }, [
      el('h1', { class: 'titre', text: T.settings.title }),
      appearance,
      sizes,
      slow,
      speak,
      sound,
    ]),
    tabBar(app, 'settings'),
  );
}

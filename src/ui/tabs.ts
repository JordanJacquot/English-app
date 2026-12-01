import type { App } from './app';
import { button, el } from './dom';
import { icon, type IconName } from './icons';
import { T } from './texts';

export type Tab = 'home' | 'more' | 'progress' | 'settings';

const TABS: { name: Tab; icon: IconName; label: string }[] = [
  { name: 'home', icon: 'home', label: T.tabs.home },
  { name: 'more', icon: 'path', label: T.tabs.more },
  { name: 'progress', icon: 'chart', label: T.tabs.progress },
  { name: 'settings', icon: 'sliders', label: T.tabs.settings },
];

/**
 * La barre d'onglets, fixée en bas de l'écran : quatre boutons, l'icône au-dessus du libellé, l'onglet courant marqué
 * (aria-current="page"). Un appui coupe le son en cours et ouvre l'écran. L'écran qui l'affiche porte la classe
 * .avec-onglets, qui réserve sa hauteur.
 */
export function tabBar(app: App, current: Tab): HTMLElement {
  return el(
    'nav',
    { class: 'onglets', attrs: { 'aria-label': T.tabs.label } },
    TABS.map((tab) =>
      button(
        { class: 'onglet', attrs: tab.name === current ? { 'aria-current': 'page' } : {} },
        () => {
          void app.voice.stop();
          app.go({ name: tab.name });
        },
        [icon(tab.icon), el('span', { class: 'onglet-nom', text: tab.label })],
      ),
    ),
  );
}

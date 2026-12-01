import type { Item } from '../content/types';
import type { Rng } from '../core/choices';
import { toDay, type Day } from '../core/dates';
import { loadProgress, saveProgress, type KeyValueStore, type Progress, type Settings } from '../core/progress';
import type { SessionPlan } from '../core/session';
import { exitApp, onBackButton } from '../platform/back';
import type { Voice } from '../platform/voice';
import { button, el } from './dom';
import { T } from './texts';
import * as done from './screens/done';
import * as home from './screens/home';
import * as more from './screens/more';
import * as session from './screens/session';
import * as settings from './screens/settings';

export interface App {
  progress: Progress;
  voice: Voice;
  store: KeyValueStore;
  rng: Rng;
  today(): Day;
  /** Vide l'écran, affiche `screen`, remonte en haut, et remet `onBack` à null. */
  go(screen: Screen): void;
  /** Remplace app.progress, applique la taille du texte, enregistre. */
  save(p: Progress): Promise<void>;
  /**
   * Retour du téléphone propre à l'écran affiché (en séance : comme la croix). Remis à null à chaque `go` ;
   * un écran qui en a besoin le pose pendant son `render`.
   */
  onBack: (() => void) | null;
  /** Ce que fait le bouton retour du téléphone : `onBack` s'il est posé, sinon l'accueil, et sur l'accueil quitter. */
  back(): void;
}

export type Screen =
  | { name: 'home' }
  | { name: 'session'; plan: SessionPlan }
  | { name: 'done'; plan: SessionPlan; newItems: Item[] }
  | { name: 'more' }
  | { name: 'words' }
  | { name: 'settings' };

export type ScreenName = Screen['name'];
export type ScreenOf<N extends ScreenName> = Extract<Screen, { name: N }>;
/** Ce qu'exporte chaque module d'écran. */
export type RenderScreen<N extends ScreenName> = (app: App, root: HTMLElement, screen: ScreenOf<N>) => void;

/** Écran provisoire des parties pas encore construites (retiré par les tâches suivantes). */
function renderSoon(app: App, root: HTMLElement): void {
  root.append(
    el('main', { class: 'ecran' }, [
      el('p', { class: 'texte', text: T.soon.text }),
      button({ class: 'bouton bouton-secondaire', text: T.common.back }, () => app.go({ name: 'home' })),
    ]),
  );
}

/** Un écran par nom : pour brancher un écran, importer son module et remplacer sa ligne. */
const SCREENS: { [N in ScreenName]: RenderScreen<N> } = {
  home: home.render,
  session: session.render,
  done: done.render,
  more: more.render,
  words: renderSoon,
  settings: settings.render,
};

const SIZE_CLASSES: Record<Settings['textSize'], string> = {
  normal: 'taille-normal',
  grand: 'taille-grand',
  'tres-grand': 'taille-tres-grand',
};

/** Pose la classe de taille du texte sur <html>, et retire les autres. */
export function applyTextSize(size: Settings['textSize']): void {
  const html = document.documentElement;
  html.classList.remove(...Object.values(SIZE_CLASSES));
  html.classList.add(SIZE_CLASSES[size]);
}

export async function startApp(
  root: HTMLElement,
  deps: { voice: Voice; store: KeyValueStore; rng: Rng; now: () => Date },
): Promise<App> {
  const progress = await loadProgress(deps.store);
  applyTextSize(progress.settings.textSize);
  let current: ScreenName = 'home';

  const app: App = {
    progress,
    voice: deps.voice,
    store: deps.store,
    rng: deps.rng,
    onBack: null,
    today: () => toDay(deps.now()),
    go(screen) {
      app.onBack = null;
      current = screen.name;
      root.replaceChildren();
      (SCREENS[screen.name] as RenderScreen<ScreenName>)(app, root, screen);
      window.scrollTo(0, 0);
    },
    async save(p) {
      app.progress = p;
      applyTextSize(p.settings.textSize);
      await saveProgress(deps.store, p);
    },
    back() {
      if (app.onBack) app.onBack();
      else if (current !== 'home') app.go({ name: 'home' });
      else exitApp();
    },
  };

  onBackButton(() => app.back());
  app.go({ name: 'home' });
  return app;
}

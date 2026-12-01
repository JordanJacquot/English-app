import type { Item } from '../content/types';
import type { Rng } from '../core/choices';
import { toDay, type Day } from '../core/dates';
import { loadProgress, saveProgress, type KeyValueStore, type Progress, type Settings } from '../core/progress';
import type { SessionPlan } from '../core/session';
import { exitApp, onBackButton } from '../platform/back';
import type { Orientation } from '../platform/orientation';
import type { Voice } from '../platform/voice';
import * as dialogue from './screens/dialogue';
import * as done from './screens/done';
import * as home from './screens/home';
import * as more from './screens/more';
import * as progressScreen from './screens/progress';
import * as session from './screens/session';
import * as settings from './screens/settings';
import { applyTheme } from './theme';

export interface App {
  progress: Progress;
  voice: Voice;
  /**
   * Sens de l'écran : la verticale partout, l'horizontale seulement pendant le jeu « Relier » (c'est l'écran de
   * séance qui en décide). Ne fait rien hors du téléphone.
   */
  orientation: Orientation;
  store: KeyValueStore;
  rng: Rng;
  /** Le téléphone a-t-il une voix anglaise ? null tant que la réponse n'est pas connue. */
  hasVoice: boolean | null;
  /**
   * Redemande au téléphone s'il a une voix anglaise, sans attendre. Un oui s'applique tout de suite ; un non n'est
   * retenu qu'après deux nouvelles demandes, 2,5 secondes d'écart chacune (au démarrage, le moteur de voix d'Android
   * peut répondre non avant d'être prêt). Une vérification plus récente annule la précédente.
   */
  checkVoice(): void;
  today(): Day;
  /** Vide l'écran, affiche `screen`, remonte en haut, et remet `onBack` à null. */
  go(screen: Screen): void;
  /** Remplace app.progress, applique la taille du texte et le thème, enregistre. */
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
  | { name: 'progress' }
  | { name: 'settings' }
  | { name: 'dialogue'; id: string };

export type ScreenName = Screen['name'];
export type ScreenOf<N extends ScreenName> = Extract<Screen, { name: N }>;
/** Ce qu'exporte chaque module d'écran. */
export type RenderScreen<N extends ScreenName> = (app: App, root: HTMLElement, screen: ScreenOf<N>) => void;

/** Un écran par nom : pour brancher un écran, importer son module et remplacer sa ligne. */
const SCREENS: { [N in ScreenName]: RenderScreen<N> } = {
  home: home.render,
  session: session.render,
  done: done.render,
  more: more.render,
  progress: progressScreen.render,
  settings: settings.render,
  dialogue: dialogue.render,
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

/** Demandes qui doivent toutes répondre non pour croire qu'il n'y a pas de voix anglaise, et leur écart. */
const VOICE_ASKS = 3;

const NO_ROTATION: Orientation = { lockLandscape: async () => {}, lockPortrait: async () => {} };
const VOICE_RETRY_DELAY = 2_500;

export async function startApp(
  root: HTMLElement,
  deps: { voice: Voice; store: KeyValueStore; rng: Rng; now: () => Date; orientation?: Orientation },
): Promise<App> {
  // Sans sens de l'écran fourni (essais), rien ne tourne.
  const orientation = deps.orientation ?? NO_ROTATION;
  // Le manifeste ne bloque plus l'écran à la verticale : l'appli l'impose elle-même, sauf pendant « Relier ».
  // Demandé avant tout le reste, pour que l'appli soit droite le plus tôt possible.
  void orientation.lockPortrait();
  const progress = await loadProgress(deps.store);
  applyTextSize(progress.settings.textSize);
  applyTheme(progress.settings.theme);
  let current: ScreenName = 'home';

  const app: App = {
    progress,
    voice: deps.voice,
    orientation,
    store: deps.store,
    rng: deps.rng,
    hasVoice: null,
    checkVoice: () => checkVoice(),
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
      applyTheme(p.settings.theme);
      await saveProgress(deps.store, p);
    },
    back() {
      if (app.onBack) app.onBack();
      else if (current !== 'home') app.go({ name: 'home' });
      else exitApp();
    },
  };

  /** Redessine l'accueil s'il est affiché. */
  function refreshHome(): void {
    if (current === 'home') app.go({ name: 'home' });
  }

  /** Numéro de la vérification la plus récente, et sa reprise en attente. */
  let voiceCheck = 0;
  let voiceRetry: ReturnType<typeof setTimeout> | undefined;

  /** Retient la réponse ; l'accueil suit si l'avis doit apparaître ou disparaître. */
  function setVoice(has: boolean): void {
    const noticeBefore = app.hasVoice === false;
    app.hasVoice = has;
    if (noticeBefore !== (has === false)) refreshHome();
  }

  function checkVoice(): void {
    const id = ++voiceCheck;
    clearTimeout(voiceRetry);
    let noCount = 0;
    const ask = (): void => {
      void app.voice
        .hasEnglishVoice()
        .then((has) => {
          if (id !== voiceCheck || !root.isConnected) return;
          if (has) return setVoice(true);
          noCount++;
          if (noCount >= VOICE_ASKS) return setVoice(false);
          voiceRetry = setTimeout(() => {
            if (root.isConnected) ask();
          }, VOICE_RETRY_DELAY);
        })
        .catch((e: unknown) => console.warn(e));
    };
    ask();
  }

  /** Retour au premier plan : l'accueil peut avoir changé de jour, et la voix a pu être installée entre-temps. */
  function onVisibility(): void {
    if (!root.isConnected) {
      document.removeEventListener('visibilitychange', onVisibility);
      return;
    }
    if (document.visibilityState !== 'visible') return;
    refreshHome();
    checkVoice();
  }

  onBackButton(() => app.back());
  document.addEventListener('visibilitychange', onVisibility);
  app.go({ name: 'home' });
  checkVoice();
  return app;
}

import type { Item } from '../../content/types';
import { applySession } from '../../core/apply';
import type { Progress } from '../../core/progress';
import { INTRO_TYPES, UNSCORED } from '../../core/exercises';
import {
  answer,
  currentCard,
  dropSpeak,
  next,
  ratio,
  skipCard,
  startRunner,
  type RunnerState,
} from '../../core/runner';
import { withoutListen, type Card, type CardType } from '../../core/session';
import type { App, ScreenOf } from '../app';
import { button, el } from '../dom';
import { icon } from '../icons';
import { T } from '../texts';
import * as build from '../cards/build';
import * as choice from '../cards/choice';
import * as discover from '../cards/discover';
import * as gap from '../cards/gap';
import * as hear from '../cards/hear';
import * as intro from '../cards/intro';
import * as match from '../cards/match';
import * as memory from '../cards/memory';
import * as order from '../cards/order';
import { LISTENED, SKIP_CARD, type AutoNext } from '../cards/parts';
import * as reply from '../cards/reply';
import * as scene from '../cards/scene';
import * as speak from '../cards/speak';
import * as spell from '../cards/spell';
import * as truefalse from '../cards/truefalse';

type RenderCard = (
  app: App,
  root: HTMLElement,
  card: Card,
  onAnswer: (correct: boolean) => void,
  onNext: () => void,
  autoNext: AutoNext,
) => void;

/** Attente maximale de la vérification du micro, en millisecondes. */
const CAN_LISTEN_DELAY = 10_000;

/**
 * Après une bonne réponse, la séance passe seule à la carte suivante (le bouton « Suivant », tout en bas, était
 * trop près des boutons du téléphone). Elle attend la fin de la phrase que la carte dit à ce moment, et en tout cas
 * au moins AUTO_NEXT_MIN, au plus AUTO_NEXT_MAX après la réponse, en millisecondes.
 */
export const AUTO_NEXT_MIN = 1_100;
export const AUTO_NEXT_MAX = 4_000;
/**
 * Pendant l'attente, un appui sur la carte (hors de ses boutons) fait passer tout de suite, mais pas pendant ces
 * premières millisecondes : un double appui par habitude ne saute pas le bravo.
 */
export const AUTO_NEXT_TAP_GUARD = 400;

let autoNextMin = AUTO_NEXT_MIN;
let autoNextMax = AUTO_NEXT_MAX;
let autoNextTapGuard = AUTO_NEXT_TAP_GUARD;

/**
 * Pour les tests seulement : raccourcit ces délais (sans argument, remet ceux de l'appli), pour jouer une séance
 * entière sans attendre. Renvoie les délais d'avant, dans le même ordre.
 */
export function setAutoNextDelays(
  min = AUTO_NEXT_MIN,
  max = AUTO_NEXT_MAX,
  tapGuard = AUTO_NEXT_TAP_GUARD,
): [number, number, number] {
  const before: [number, number, number] = [autoNextMin, autoNextMax, autoNextTapGuard];
  autoNextMin = min;
  autoNextMax = max;
  autoNextTapGuard = tapGuard;
  return before;
}

/** Une carte dont le type n'a pas (encore) d'écran est passée sans être notée : la séance ne plante jamais. */
const CARDS: Partial<Record<CardType, RenderCard>> = {
  discover: discover.render,
  recognize: choice.render,
  listen: choice.render,
  translate: choice.render,
  order: order.render,
  speak: speak.render,
  truefalse: truefalse.render,
  gap: gap.render,
  spell: spell.render,
  match: match.render,
  memory: memory.render,
  scene: scene.render,
  hear: hear.render,
  build: build.render,
  reply: reply.render,
};

/**
 * Où en est le jeu « Relier » : `off`, ce n'est pas la carte courante ; `step`, c'est la carte courante (sa
 * présentation ou l'écran « Tourne ton téléphone ») ; `game`, le jeu est affiché, à l'horizontale.
 */
type MatchPhase = 'off' | 'step' | 'game';

/**
 * Mène une séance : barre de progression et croix en haut, une carte à la fois. Tout enregistrement se calcule depuis
 * `base`, la progression au début de la séance, pour ne jamais rien compter deux fois.
 */
export function render(app: App, root: HTMLElement, screen: ScreenOf<'session'>): void {
  // Sans voix anglaise, écouter et épeler demanderaient d'entendre le mot : on lit à la place.
  const plan = app.hasVoice === false ? withoutListen(screen.plan, app.rng) : screen.plan;
  if (plan.cards.length === 0) {
    app.go({ name: 'home' });
    return;
  }

  // Change seulement quand une présentation « Nouveau jeu » est vue : chaque enregistrement suivant la garde.
  let base = app.progress;
  // Le jour du début : une séance finie après minuit compte pour le jour où elle a commencé.
  const today = app.today();
  let state: RunnerState = startRunner(plan);
  let shownRatio = 0;
  /** Change à chaque carte : les appuis venus d'une carte déjà quittée sont ignorés. */
  let cardToken = 0;
  let speakChecked = false;
  let waitTimer: ReturnType<typeof setTimeout> | undefined;
  /** Le passage tout seul à la suite en attente (un au plus) : ses minuteries, annulées dès que la carte change. */
  let autoTimers: ReturnType<typeof setTimeout>[] = [];
  let autoPending = false;
  /** Change à chaque attente lancée ou relancée : une attente remplacée ne fait plus rien. */
  let autoRun = 0;
  /** Faux pendant les premières millisecondes de l'attente : un appui sur la carte ne fait pas encore passer. */
  let tapReady = false;

  /** Arrête les minuteries de l'attente en cours, sans la terminer (elle peut être relancée). */
  function clearAutoTimers(): void {
    autoRun++;
    for (const t of autoTimers) clearTimeout(t);
    autoTimers = [];
  }

  function cancelAuto(): void {
    autoPending = false;
    tapReady = false;
    clearAutoTimers();
  }

  const fill = el('div');
  const bar = el(
    'div',
    {
      class: 'barre',
      attrs: { role: 'progressbar', 'aria-label': T.session.progress, 'aria-valuemin': '0', 'aria-valuemax': '100' },
    },
    [fill],
  );
  const closeButton = button(
    { class: 'bouton-icone fermer', attrs: { 'aria-label': T.session.close } },
    () => close(),
    [icon('close')],
  );
  let body = el('section', { class: 'carte-seance' });
  const header = el('header', { class: 'seance-haut' }, [closeButton, bar]);
  const main = el('main', { class: 'ecran seance' }, [header, body]);
  /** Ce qu'un jeu a posé dans l'en-tête (« Passer ce jeu » de Relier), retiré dès que le jeu n'est plus affiché. */
  let headerExtra: HTMLElement | null = null;
  /** Le nettoyage du jeu Relier affiché (ses écouteurs sur la fenêtre), appelé dès qu'il n'est plus affiché. */
  let disposeGame: (() => void) | null = null;

  const save = (finished: boolean): void => store(applySession(base, plan, state.results, today, finished));

  /** Enregistre sans attendre ; un échec est seulement noté, la séance continue. */
  function store(p: Progress): void {
    app.save(p).catch((e: unknown) => console.warn(e));
  }

  let matchPhase: MatchPhase = 'off';

  /**
   * Le seul endroit qui décide du sens de l'écran pendant la séance. À l'horizontale (et en-tête resserré) seulement
   * pendant le jeu « Relier » affiché. Dès qu'il n'est plus affiché, pour quelque phase que ce soit, ou dès que la
   * carte « Relier » n'est plus la carte courante, quel que soit le chemin (suivant, passer, croix, retour du
   * téléphone, fin), retour à la verticale ; le jeu quitté est nettoyé. Appelé à chaque carte montrée, à la sortie
   * de l'écran (`leave`) et quand le jeu s'affiche. Au retour au premier plan, `onVisibility` redemande seulement
   * l'horizontale si le jeu est encore affiché.
   */
  function orient(phase: MatchPhase): void {
    const before = matchPhase;
    matchPhase = phase;
    main.classList.toggle('seance-relier', phase === 'game');
    if (phase !== 'game') {
      headerExtra?.remove();
      headerExtra = null;
      disposeGame?.();
      disposeGame = null;
    }
    if (phase === 'game') void app.orientation.lockLandscape();
    // Quitter le jeu affiché, pour quelque phase que ce soit (une autre carte Relier comprise), ou quitter une carte
    // Relier : la verticale.
    else if (before === 'game' || (phase === 'off' && before !== 'off')) void app.orientation.lockPortrait();
  }

  function onVisibility(): void {
    if (!main.isConnected) {
      document.removeEventListener('visibilitychange', onVisibility);
      return;
    }
    if (document.visibilityState === 'hidden') save(false);
    // Le jeu « Relier » affiché reste en largeur pendant l'arrière-plan ; au retour, l'horizontale est redemandée
    // (au cas où le téléphone l'aurait relâchée).
    else if (document.visibilityState === 'visible' && matchPhase === 'game') void app.orientation.lockLandscape();
  }

  /** Quitte l'écran : plus de son, plus d'écoute de la mise en arrière-plan, l'écran à la verticale. */
  function leave(): void {
    cardToken++;
    clearTimeout(waitTimer);
    cancelAuto();
    document.removeEventListener('visibilitychange', onVisibility);
    orient('off');
    void app.voice.stop();
  }

  /**
   * La croix ou le retour du téléphone. Sur la dernière carte déjà répondue (le bravo d'un jeu compris), plus rien
   * n'est à jouer : la séance est finie comme par « Suivant ». Sinon, enregistrement partiel et accueil.
   */
  function close(): void {
    if (state.answered && next(state).done) {
      finish();
      return;
    }
    leave();
    save(false);
    app.go({ name: 'home' });
  }

  function finish(): void {
    leave();
    const final = applySession(base, plan, state.results, today, true);
    const newItems: Item[] = [];
    for (const c of plan.cards) {
      const id = c.item.id;
      if (base.items[id] === undefined && final.items[id] !== undefined && !newItems.some((i) => i.id === id)) {
        newItems.push(c.item);
      }
    }
    store(final);
    app.go({ name: 'done', plan, newItems });
  }

  function drawBar(): void {
    shownRatio = Math.max(shownRatio, ratio(state));
    const percent = Math.round(shownRatio * 100);
    fill.style.width = `${percent}%`;
    bar.setAttribute('aria-valuenow', String(percent));
  }

  /** Après un changement de file : la fin, ou la carte courante. */
  function proceed(): void {
    if (state.done) finish();
    else showCard();
  }

  function showCard(): void {
    const token = ++cardToken;
    cancelAuto();
    drawBar();
    const card = currentCard(state)!;
    orient(card.type === 'match' ? 'step' : 'off');
    const fresh = el('section', { class: 'carte-seance' });
    body.replaceWith(fresh);
    body = fresh;

    if (card.type === 'speak' && !speakChecked) {
      // Au premier « Dire » : sans micro utilisable, on retire ces cartes sans rien dire. Si le téléphone ne répond
      // pas (demande d'autorisation laissée ouverte), on fait comme s'il n'y avait pas de micro.
      speakChecked = true;
      body.append(el('p', { class: 'consigne', text: T.session.wait }));
      const noAnswer = new Promise<boolean>((resolve) => {
        waitTimer = setTimeout(() => resolve(false), CAN_LISTEN_DELAY);
      });
      void Promise.race([app.voice.canListen(), noAnswer]).then((ok) => {
        clearTimeout(waitTimer);
        if (token !== cardToken) return;
        if (ok) showCard();
        else {
          state = dropSpeak(state);
          proceed();
        }
      });
      window.scrollTo(0, 0);
      return;
    }

    if (INTRO_TYPES.includes(card.type) && !base.seenIntros.includes(card.type) && intro.hasIntro(card.type)) {
      // Premier exercice de ce genre : la présentation « Nouveau jeu » à la place de la carte, sans rien compter.
      // Vue, elle est notée dans la base de la séance et enregistrée tout de suite : elle ne revient jamais, même si
      // la séance est quittée juste après.
      const type = card.type;
      intro.render(body, type, () => {
        if (token !== cardToken) return;
        base = { ...base, seenIntros: [...base.seenIntros, type] };
        save(false);
        showCard();
      });
      window.scrollTo(0, 0);
      return;
    }

    body.dataset.carte = card.type;
    // Épeler : l'identifiant donnerait le mot à écrire ; la carte est repérée par son rang dans la séance.
    body.dataset.element = card.type === 'spell' ? String(state.shown) : card.item.id;
    const onAnswer = (correct: boolean): void => {
      if (token !== cardToken || state.answered) return;
      state = answer(state, correct);
      drawBar();
    };
    const onNext = (): void => {
      if (token !== cardToken || !state.answered) return;
      cancelAuto();
      void app.voice.stop();
      state = next(state);
      proceed();
    };

    /**
     * Lance (ou relance) l'attente : la suite vient quand `speech` est dite et au moins AUTO_NEXT_MIN plus tard, au
     * plus AUTO_NEXT_MAX plus tard (une voix qui ne dit jamais avoir fini ne bloque rien).
     */
    const waitThenNext = (speech?: Promise<void>): void => {
      clearAutoTimers();
      const run = autoRun;
      tapReady = false;
      const after = (ms: number): Promise<void> =>
        new Promise((resolve) => {
          autoTimers.push(setTimeout(resolve, ms));
        });
      void after(autoNextTapGuard).then(() => {
        if (run === autoRun) tapReady = true;
      });
      const spoken = Promise.all([after(autoNextMin), speech ?? Promise.resolve()]);
      void Promise.race([spoken, after(autoNextMax)]).then(() => {
        if (token === cardToken && autoPending && run === autoRun) onNext();
      });
    };
    /**
     * Bonne réponse : la suite vient seule. Une carte quittée, par quelque chemin que ce soit, n'est jamais passée
     * après coup.
     */
    const autoNext: AutoNext = (speech) => {
      if (token !== cardToken || !state.answered || autoPending) return;
      autoPending = true;
      waitThenNext(speech);
    };
    // Pendant l'attente, un appui sur la carte hors de ses boutons fait passer tout de suite (passé les premières
    // millisecondes) ; un bouton (écouter, lien) fait seulement ce qu'il fait.
    body.addEventListener('click', (e) => {
      if (token !== cardToken || !autoPending || !tapReady) return;
      if (e.target instanceof Element && e.target.closest('button, a')) return;
      onNext();
    });
    // Elle redemande le son pendant l'attente : on ne le coupe pas, l'attente repart de cet appui.
    body.addEventListener(LISTENED, (e) => {
      if (token !== cardToken || !autoPending) return;
      waitThenNext((e as CustomEvent<Promise<void>>).detail);
    });
    const renderCard = CARDS[card.type];
    if (renderCard === undefined) {
      // Pas d'écran pour ce type : un jeu compte comme fait, une carte notée est retirée sans résultat.
      if (UNSCORED.includes(card.type)) {
        onAnswer(true);
        onNext();
      } else {
        state = skipCard(state);
        proceed();
      }
      return;
    }
    renderCard(app, body, card, onAnswer, onNext, autoNext);

    // « Relier » : après « C'est fait », le jeu se joue à l'horizontale, « Passer ce jeu » à droite de la barre.
    body.addEventListener(match.GAME_LANDSCAPE, (e) => {
      if (token !== cardToken || state.answered) return;
      orient('game');
      const { skip, dispose } = (e as CustomEvent<match.GameLandscapeDetail>).detail;
      header.append(skip);
      headerExtra = skip;
      disposeGame = dispose;
    });

    // « Passer » : la carte est retirée sans résultat ni remise, le niveau ne change pas.
    body.addEventListener(SKIP_CARD, () => {
      if (token !== cardToken || state.answered) return;
      void app.voice.stop();
      state = skipCard(state);
      proceed();
    });

    if (card.type === 'speak') {
      // Le micro n'a pas pu écouter (pas d'internet, service en panne) : comme « Je ne peux pas parler
      // maintenant », sans rien dire.
      body.addEventListener(speak.MIC_UNAVAILABLE, () => {
        if (token !== cardToken || state.answered) return;
        void app.voice.stop();
        state = dropSpeak(state);
        proceed();
      });
      const skip = button({ class: 'lien', text: T.session.cantSpeak }, () => {
        if (token !== cardToken) return;
        const wasAnswered = state.answered;
        void app.voice.stop();
        state = dropSpeak(state);
        if (wasAnswered) skip.remove();
        else proceed();
      });
      body.append(skip);
    }
    // Chaque carte se montre depuis le haut : la barre, la croix et la question restent visibles.
    window.scrollTo(0, 0);
  }

  app.onBack = close;
  document.addEventListener('visibilitychange', onVisibility);
  root.append(main);
  showCard();
}

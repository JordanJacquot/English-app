// Une petite conversation : une scène de la vie réelle en bulles. L'autre personne parle (sa réplique est dite, la
// traduction dessous) ; à son tour, elle choisit sa réponse parmi trois et la valide. Une réponse qui ne va pas est
// signalée d'un mot neutre et s'éteint ; elle réessaie. Rien n'est compté, aucune note : à la fin, un bravo, et la
// conversation est notée comme faite. La croix (ou le retour du téléphone) quitte sans rien enregistrer.
import { shuffle } from '../../core/choices';
import { findDialogue } from '../../content/dialogues';
import type { DialogueTurn } from '../../content/dialogues/types';
import type { App, ScreenOf } from '../app';
import { button, el, fr } from '../dom';
import { icon } from '../icons';
import { pick, T } from '../texts';
import * as intro from '../cards/intro';
import { say } from '../cards/parts';

/** Pause avant la réplique suivante de l'autre personne (après sa bonne réponse, ou entre deux répliques), en ms. */
export const NEXT_TURN_DELAY = 900;
/** Attente maximale de la fin d'une phrase dite avant d'enchaîner : une voix qui ne répond pas ne bloque rien. */
export const SPEECH_MAX = 8_000;

/** Fait défiler pour montrer `target` (sans rien faire si le navigateur ne sait pas). */
function reveal(target: HTMLElement, block: ScrollLogicalPosition): void {
  if (target.isConnected && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block });
}

/**
 * Garde `text` sur une seule ligne dans `node` : s'il ne tient pas, des mots entiers sont retirés à la fin et
 * remplacés par « … » (jamais un mot coupé ; un seul mot trop long reste entier). Renvoie vrai si le texte a été
 * raccourci.
 */
export function fitOneLine(node: HTMLElement, text: string): boolean {
  node.textContent = text;
  const over = (): boolean => node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1;
  const words = text.split(' ');
  if (words.length < 2 || !over()) return false;
  while (words.length > 1 && over()) {
    words.pop();
    node.textContent = `${words.join(' ')}…`;
  }
  return true;
}

export function render(app: App, root: HTMLElement, screen: ScreenOf<'dialogue'>): void {
  const dialogue = findDialogue(screen.id);
  if (!dialogue) {
    app.go({ name: 'home' });
    return;
  }

  /** Change à la sortie de l'écran : une minuterie ou une voix venue après ne fait plus rien. */
  let token = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Rang de la réplique à montrer ensuite. */
  let turnIndex = 0;

  const place = fr(dialogue.place);
  const title = fr(dialogue.title);
  const placeLine = el('span', { class: 'surtitre' });
  const titleLine = el('span', { class: 'conversation-titre' });
  const heading = el('h1', { class: 'conversation-titres' }, [placeLine, titleLine]);
  const closeButton = button(
    { class: 'bouton-icone fermer', attrs: { 'aria-label': T.dialogue.close } },
    () => close(),
    [icon('close')],
  );
  const header = el('header', { class: 'conversation-haut' }, [closeButton, heading]);
  let body = el('section', { class: 'conversation-corps' });
  const main = el('main', { class: 'ecran conversation', attrs: { 'data-conversation': dialogue.id } }, [header, body]);
  const list = el('ol', { class: 'bulles', attrs: { 'aria-label': T.dialogue.conversation, 'aria-live': 'polite' } });

  /** L'en-tête collé reste compact : le lieu et le titre sur une ligne chacun, raccourcis entre deux mots si besoin. */
  function fitHeader(): void {
    const placeCut = fitOneLine(placeLine, place);
    const titleCut = fitOneLine(titleLine, title);
    // Raccourci à l'écran : le lecteur d'écran lit quand même le lieu et le titre en entier.
    if (placeCut || titleCut) heading.setAttribute('aria-label', `${place}, ${title}`);
    else heading.removeAttribute('aria-label');
  }

  function onResize(): void {
    if (!main.isConnected) window.removeEventListener('resize', onResize);
    else fitHeader();
  }

  function leave(): void {
    token++;
    clearTimeout(timer);
    window.removeEventListener('resize', onResize);
    void app.voice.stop();
  }

  function close(): void {
    leave();
    app.go({ name: 'home' });
  }

  /** Défile après le rendu (`app.go` remonte la page juste après) ; rien si l'écran a été quitté entre-temps. */
  function revealLater(target: HTMLElement, block: ScrollLogicalPosition = 'nearest'): void {
    const t = token;
    queueMicrotask(() => {
      if (t === token) reveal(target, block);
    });
  }

  /** Lance `next` après la pause, seulement si l'écran n'a pas été quitté. */
  function later(next: () => void): void {
    const t = token;
    timer = setTimeout(() => {
      if (t === token) next();
    }, NEXT_TURN_DELAY);
  }

  function bubble(turn: DialogueTurn): HTMLElement {
    const mine = turn.who === 'you';
    return el('li', { class: `bulle ${mine ? 'bulle-moi' : 'bulle-autre'}`, attrs: { 'data-qui': mine ? 'moi' : 'autre' } }, [
      el('div', { class: 'bulle-textes' }, [
        el('p', { class: 'bulle-en', text: turn.en, attrs: { lang: 'en' } }),
        el('p', { class: 'bulle-fr', text: fr(turn.fr) }),
      ]),
      !mine &&
        button({ class: 'bouton-rond bulle-ecoute', attrs: { 'aria-label': T.dialogue.listen } }, () => say(app, turn.en), [
          icon('sound'),
        ]),
    ]);
  }

  /** Montre la réplique de rang `turnIndex` : celle de l'autre personne, son tour à elle, ou la fin. */
  function advance(): void {
    const turn = dialogue!.turns[turnIndex];
    if (turn === undefined) {
      finish();
      return;
    }
    if (turn.who === 'you') {
      ask(turn);
      return;
    }
    list.append(bubble(turn));
    const speech = app.voice.speak(turn.en, { slow: app.progress.settings.slowVoice }).catch(() => {});
    turnIndex++;
    const following = dialogue!.turns[turnIndex];
    if (following === undefined) finish();
    else if (following.who === 'you') advance();
    else {
      // Deux répliques de suite : la seconde attend que la première soit dite (ou un temps maximal), puis la pause.
      const t = token;
      const cap = new Promise<void>((resolve) => setTimeout(resolve, SPEECH_MAX));
      void Promise.race([speech, cap]).then(() => {
        if (t === token) later(advance);
      });
      revealLater(list.lastElementChild as HTMLElement);
    }
  }

  /**
   * Son tour : les trois réponses mélangées, « Valider » éteint tant qu'aucune n'est choisie. La question prend le
   * focus ; la page s'aligne sur le haut de la dernière réplique de l'autre personne, qui reste lisible au-dessus.
   */
  function ask(turn: DialogueTurn): void {
    const t = token;
    let selected: HTMLButtonElement | null = null;
    let answered = false;
    const feedback = el('div', { class: 'conversation-retour', attrs: { 'aria-live': 'polite' } });
    const validate = button({ class: 'bouton bouton-suivant', text: T.cards.validate }, () => confirm());
    validate.disabled = true;

    const options = shuffle([turn.en, ...(turn.wrong ?? [])], app.rng).map((en) => {
      const b = button({ class: 'bouton choix', text: en, attrs: { lang: 'en', 'aria-pressed': 'false' } }, () => {
        if (t !== token || answered || b.disabled) return;
        selected = b;
        for (const o of options) o.setAttribute('aria-pressed', String(o === b));
        feedback.replaceChildren();
        validate.disabled = false;
        say(app, en);
      });
      return b;
    });

    const question = el('p', { class: 'surtitre conversation-question', text: T.dialogue.choose, attrs: { tabindex: '-1' } });
    const block = el('div', { class: 'conversation-choix' }, [
      question,
      el('div', { class: 'reponses' }, options),
      feedback,
      validate,
    ]);

    function confirm(): void {
      if (t !== token || answered || selected === null) return;
      const chosen = selected;
      selected = null;
      if (chosen.textContent === turn.en) {
        answered = true;
        block.remove();
        list.append(bubble(turn));
        turnIndex++;
        if (dialogue!.turns[turnIndex] === undefined) {
          finish();
          return;
        }
        revealLater(list.lastElementChild as HTMLElement);
        later(advance);
        return;
      }
      // Pas la bonne : un mot neutre, la réponse s'éteint sans disparaître (rien ne bouge), elle réessaie.
      chosen.disabled = true;
      chosen.setAttribute('aria-pressed', 'false');
      validate.disabled = true;
      feedback.replaceChildren(el('p', { class: 'message conversation-message', text: T.dialogue.notQuite }));
    }

    body.append(block);
    question.focus({ preventScroll: true });
    const asked = lastOther();
    if (asked) revealLater(asked, 'start');
    else revealLater(block);
  }

  /** La dernière bulle de l'autre personne, s'il y en a une. */
  function lastOther(): HTMLElement | null {
    const all = list.querySelectorAll<HTMLElement>('.bulle-autre');
    return all.length > 0 ? all[all.length - 1] : null;
  }

  /** La dernière réplique est passée : la conversation est notée faite tout de suite, puis bravo et « Terminer ». */
  function finish(): void {
    const p = app.progress;
    if (!p.dialoguesDone.includes(dialogue!.id)) {
      app.save({ ...p, dialoguesDone: [...p.dialoguesDone, dialogue!.id] }).catch((e: unknown) => console.warn(e));
    }
    const done = button({ class: 'bouton bouton-principal' }, () => close(), [
      el('span', { class: 'bouton-titre', text: T.dialogue.finish }),
    ]);
    const end = el('div', { class: 'conversation-fin' }, [
      el('p', { class: 'bravo', text: pick(T.dialogue.cheers, app.rng) }),
      done,
    ]);
    body.append(end);
    done.focus({ preventScroll: true });
    revealLater(end);
  }

  function begin(): void {
    const fresh = el('section', { class: 'conversation-corps' }, [list]);
    body.replaceWith(fresh);
    body = fresh;
    advance();
  }

  app.onBack = close;
  root.append(main);
  fitHeader();
  window.addEventListener('resize', onResize);
  // La police de l'appli peut arriver après le premier affichage et changer la largeur des mots.
  void document.fonts?.ready.then(() => {
    if (main.isConnected) fitHeader();
  });

  if (!app.progress.seenIntros.includes('dialogue')) {
    // Première conversation : la présentation « Nouveau jeu », enregistrée dès « J'ai compris ».
    const t = token;
    intro.render(body, 'dialogue', () => {
      if (t !== token) return;
      const p = app.progress;
      app.save({ ...p, seenIntros: [...p.seenIntros, 'dialogue'] }).catch((e: unknown) => console.warn(e));
      begin();
    });
    return;
  }
  begin();
}

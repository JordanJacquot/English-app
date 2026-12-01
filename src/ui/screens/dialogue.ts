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

/** Pause entre sa bonne réponse et la réplique suivante de l'autre personne, en millisecondes. */
export const NEXT_TURN_DELAY = 900;

/** Fait défiler pour montrer `target` (sans rien faire si le navigateur ne sait pas). */
function reveal(target: HTMLElement): void {
  if (target.isConnected && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' });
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

  const closeButton = button(
    { class: 'bouton-icone fermer', attrs: { 'aria-label': T.dialogue.close } },
    () => close(),
    [icon('close')],
  );
  const header = el('header', { class: 'conversation-haut' }, [
    closeButton,
    el('div', { class: 'conversation-titres' }, [
      el('p', { class: 'surtitre', text: fr(dialogue.place) }),
      el('h1', { class: 'sous-titre conversation-titre', text: fr(dialogue.title) }),
    ]),
  ]);
  let body = el('section', { class: 'conversation-corps' });
  const main = el('main', { class: 'ecran conversation', attrs: { 'data-conversation': dialogue.id } }, [header, body]);
  const list = el('ol', { class: 'bulles', attrs: { 'aria-label': T.dialogue.conversation, 'aria-live': 'polite' } });

  function leave(): void {
    token++;
    clearTimeout(timer);
    void app.voice.stop();
  }

  function close(): void {
    leave();
    app.go({ name: 'home' });
  }

  /** Défile après le rendu (`app.go` remonte la page juste après) ; rien si l'écran a été quitté entre-temps. */
  function revealLater(target: HTMLElement): void {
    const t = token;
    queueMicrotask(() => {
      if (t === token) reveal(target);
    });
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

  /** Montre les répliques à partir de `turnIndex` : celles de l'autre personne, puis son tour, ou la fin. */
  function advance(): void {
    const turn = dialogue!.turns[turnIndex];
    if (turn === undefined) {
      finish();
      return;
    }
    if (turn.who === 'other') {
      list.append(bubble(turn));
      say(app, turn.en);
      turnIndex++;
      if (dialogue!.turns[turnIndex] === undefined) finish();
      else advance();
      return;
    }
    ask(turn);
  }

  /** Son tour : les trois réponses mélangées, « Valider » éteint tant qu'aucune n'est choisie. */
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

    const block = el('div', { class: 'conversation-choix' }, [
      el('p', { class: 'surtitre', text: T.dialogue.choose }),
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
        timer = setTimeout(() => {
          if (t === token) advance();
        }, NEXT_TURN_DELAY);
        return;
      }
      // Pas la bonne : un mot neutre, la réponse s'éteint sans disparaître (rien ne bouge), elle réessaie.
      chosen.disabled = true;
      chosen.setAttribute('aria-pressed', 'false');
      validate.disabled = true;
      feedback.replaceChildren(el('p', { class: 'message conversation-message', text: T.dialogue.notQuite }));
    }

    body.append(block);
    revealLater(block);
  }

  /** La dernière réplique est passée : la conversation est notée faite tout de suite, puis bravo et « Terminer ». */
  function finish(): void {
    const p = app.progress;
    if (!p.dialoguesDone.includes(dialogue!.id)) {
      app.save({ ...p, dialoguesDone: [...p.dialoguesDone, dialogue!.id] }).catch((e: unknown) => console.warn(e));
    }
    const end = el('div', { class: 'conversation-fin' }, [
      el('p', { class: 'bravo', text: pick(T.dialogue.cheers, app.rng) }),
      button({ class: 'bouton bouton-principal' }, () => close(), [
        el('span', { class: 'bouton-titre', text: T.dialogue.finish }),
      ]),
    ]);
    body.append(end);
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

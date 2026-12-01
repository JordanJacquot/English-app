import { vi } from 'vitest';
import { allLessons, findItem, tokens } from '../../src/content';
import type { Item } from '../../src/content/types';
import { findDialogue } from '../../src/content/dialogues';
import { PATTERNS, sentence } from '../../src/content/patterns';
import { buildTile, canSpell, gapAnswer, isTrueFalseRight, spellTarget } from '../../src/core/exercises';
import type { CardType } from '../../src/core/session';
import { fr } from '../../src/ui/dom';
import { setSceneDelays } from '../../src/ui/cards/scene';
import { setAutoNextDelays } from '../../src/ui/screens/session';
import { T } from '../../src/ui/texts';

/** Laisse passer les promesses en attente (enregistrement, voix). */
export async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

/** L'échéance d'une attente de condition, en temps réel : large, pour une machine lente comme pour une rapide. */
const WAIT_LIMIT = 5_000;
/** La même échéance quand le test simule l'horloge, en temps simulé (rien ne dépend alors de la machine). */
const FAKE_LIMIT = 60_000;
/** La pause entre deux vérifications : en temps simulé si le test simule l'horloge, en temps réel sinon. */
const WAIT_STEP = 10;

/**
 * Attend que `ready` soit vrai : vérifie, puis avance l'horloge simulée (si le test en a une) ou laisse passer un peu
 * de temps réel, et recommence. Ne dépend pas de la durée d'un tour de minuterie (une quinzaine de millisecondes sur
 * Windows, environ une sur Linux). Lève `failure` seulement après l'échéance.
 */
export async function waitUntil(ready: () => boolean, failure: string): Promise<void> {
  const fake = vi.isFakeTimers();
  const start = Date.now();
  let simulated = 0;
  while (!ready()) {
    if (fake ? simulated >= FAKE_LIMIT : Date.now() - start >= WAIT_LIMIT) throw new Error(failure);
    await wait(WAIT_STEP);
    simulated += WAIT_STEP;
    if (!fake) await flush();
  }
}

/** Attend `ms` millisecondes : en avançant l'horloge si le test l'a simulée, pour de vrai sinon. */
async function wait(ms: number): Promise<void> {
  if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(ms);
  else await new Promise((r) => setTimeout(r, ms));
}

function buttonsOf(root: HTMLElement): HTMLButtonElement[] {
  return [...root.querySelectorAll('button')];
}

function press(root: HTMLElement, text: string): void {
  const b = buttonsOf(root).find((x) => (x.textContent ?? '').trim() === text);
  if (!b) throw new Error(`pas de bouton « ${text} » : ${buttonsOf(root).map((x) => x.textContent).join(' | ')}`);
  b.click();
}

function choicesOf(root: HTMLElement): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .choix')];
}

const programWords = (): Item[] =>
  allLessons()
    .flatMap((l) => l.items)
    .filter((i) => i.kind === 'word');

/** Vrai si l'anglais `en` et le français affiché `shown` sont un même mot du programme. */
function samePair(en: string, shown: string): boolean {
  return programWords().some((i) => i.en === en && fr(i.fr) === shown);
}

/**
 * Le mot à épeler : la page ne le porte pas (ni son identifiant). On le retrouve par le français affiché et les
 * tuiles proposées.
 */
function spelledItem(card: HTMLElement): Item {
  const shown = card.querySelector('.vedette-fr')!.textContent ?? '';
  const letters = [...card.querySelectorAll('.lettres .lettre')].map((b) => (b.textContent ?? '').toLowerCase());
  const found = programWords().find((i) => {
    if (!canSpell(i) || fr(i.fr) !== shown) return false;
    const left = [...letters];
    return spellTarget(i).every((l) => {
      const at = left.indexOf(l);
      if (at < 0) return false;
      left.splice(at, 1);
      return true;
    });
  });
  if (!found) throw new Error(`mot à épeler introuvable : ${shown}`);
  return found;
}

/** Relier : appui sur chaque mot anglais, puis sur sa traduction. */
function playMatch(root: HTMLElement): void {
  if (root.querySelector('.relier-tourne')) press(root, T.games.turnDone);
  const text = (b: HTMLButtonElement): string => b.querySelector('.relier-texte')?.textContent ?? '';
  for (const en of [...root.querySelectorAll<HTMLButtonElement>('.relier .relier-en')]) {
    if (en.disabled) continue;
    const target = [...root.querySelectorAll<HTMLButtonElement>('.relier .relier-fr')].find(
      (b) => !b.disabled && samePair(text(en), text(b)),
    );
    if (!target) throw new Error(`pas de traduction pour « ${text(en)} »`);
    en.click();
    target.click();
  }
}

/**
 * Paires cachées, avec une mémoire parfaite : on retourne une carte inconnue ; si sa partenaire a déjà été vue, on
 * la retourne aussi ; sinon une autre inconnue, et on attend qu'elles se recachent si elles ne vont pas ensemble.
 * Une séance peut avoir deux jeux de paires (au milieu et à la fin) : si le test ne simule pas l'horloge, elle est
 * simulée le temps de la partie (minuteries seulement), pour ne pas attendre pour de vrai.
 */
async function playMemory(root: HTMLElement): Promise<void> {
  if (vi.isFakeTimers()) return playMemoryCards(root);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  try {
    await playMemoryCards(root);
  } finally {
    vi.useRealTimers();
  }
}

async function playMemoryCards(root: HTMLElement): Promise<void> {
  const cards = (): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>('.memoire .memoire-carte')];
  const seen = new Map<number, { side: 'en' | 'fr'; text: string }>();
  const read = (i: number): { side: 'en' | 'fr'; text: string } => {
    const b = cards()[i];
    return {
      side: b.classList.contains('memoire-en') ? 'en' : 'fr',
      text: b.querySelector('.memoire-mot')?.textContent ?? '',
    };
  };
  const goTogether = (a: { side: string; text: string }, b: { side: string; text: string }): boolean =>
    a.side !== b.side && (a.side === 'en' ? samePair(a.text, b.text) : samePair(b.text, a.text));
  const open = (i: number): boolean => !cards()[i].disabled;
  const partnerOf = (i: number): number | undefined =>
    [...seen.keys()].find((j) => j !== i && open(j) && goTogether(seen.get(i)!, seen.get(j)!));

  for (let n = 0; n < 40 && root.querySelector('[data-carte] .bandeau') === null; n++) {
    // Une paire déjà connue des deux côtés.
    const known = [...seen.keys()].find((i) => open(i) && partnerOf(i) !== undefined);
    if (known !== undefined) {
      const j = partnerOf(known)!;
      cards()[known].click();
      cards()[j].click();
      continue;
    }
    const unknown = cards()
      .map((_, i) => i)
      .filter((i) => open(i) && !seen.has(i));
    const first = unknown[0];
    cards()[first].click();
    seen.set(first, read(first));
    const partner = partnerOf(first);
    if (partner !== undefined) {
      cards()[partner].click();
      continue;
    }
    const second = unknown[1];
    cards()[second].click();
    seen.set(second, read(second));
    if (!goTogether(seen.get(first)!, seen.get(second)!)) await wait(1_200);
  }
}

/**
 * La phrase d'une carte comprendre ou fabriquer : l'élément fabriqué porte l'identifiant `<modèle>#<rang du morceau>`.
 */
function patternSentence(element: string): { en: string; fr: string } {
  const [id, rank] = element.split('#');
  const p = PATTERNS.find((x) => x.id === id);
  if (!p) throw new Error(`modèle inconnu : ${element}`);
  return sentence(p, p.fillers[Number(rank)]);
}

/** La bonne réplique d'une carte répondre : l'identifiant est `<scène>#<rang de la réplique>`. */
function replyAnswer(element: string): string {
  const [id, rank] = element.split('#');
  const d = findDialogue(id);
  if (!d) throw new Error(`scène inconnue : ${element}`);
  return d.turns[Number(rank)].en;
}

export interface PlayOptions {
  /** Reçoit le type de chaque carte affichée, dans l'ordre (les présentations ne comptent pas). */
  seen?: string[];
  /**
   * Comprendre, fabriquer et répondre : vrai pour répondre faux à cette carte (son type, son élément). Les autres
   * cartes sont toujours répondues juste.
   */
  wrong?: (type: CardType, element: string) => boolean;
}

/**
 * Mène la séance affichée au bout en répondant juste, par de vrais appuis sur les boutons. Un écran « Nouveau jeu »
 * est passé par « J'ai compris ». Vrai ou faux, mot manquant et épeler : la réponse juste est lue dans la carte
 * affichée (le français montré, les mots proposés, les tuiles). Relier : un appui sur chaque mot anglais puis sur
 * sa traduction. Paires cachées : joué avec une mémoire parfaite (l'attente de 1,2 s passe toute seule si le test
 * simule l'horloge).
 * Après une bonne réponse, la séance passe seule à la suite : l'attente est ramenée à zéro le temps de la partie
 * (les délais eux-mêmes sont vérifiés à part), et « Suivant » n'est touché que là où il est proposé.
 * Écouter la scène : les répliques viennent sans attente le temps de la partie, puis « Suivant ». Comprendre,
 * fabriquer et répondre : la bonne réponse est retrouvée par l'élément de la carte (modèle ou scène et rang), et
 * `options.wrong` peut demander une réponse fausse (la carte revient alors plus tard).
 * Les cartes « dire » ne sont pas gérées : le test coupe le micro (voix qui ne peut pas écouter).
 * Renvoie le nombre de cartes vues (les présentations ne comptent pas).
 */
export async function playSessionToEnd(root: HTMLElement, options: PlayOptions = {}): Promise<number> {
  const before = setAutoNextDelays(0, 0);
  const sceneBefore = setSceneDelays(0, 0);
  try {
    return await playAll(root, options);
  } finally {
    setAutoNextDelays(...before);
    setSceneDelays(...sceneBefore);
  }
}

async function playAll(root: HTMLElement, options: PlayOptions): Promise<number> {
  let seen = 0;
  for (let n = 0; n < 200 && root.querySelector('.ecran.fin') === null; n++) {
    const intro = root.querySelector('[data-intro]');
    if (intro) {
      press(root, T.intro.ok);
      await waitUntil(() => !intro.isConnected || root.querySelector('[data-intro]') !== intro, 'la présentation ne se ferme pas');
      continue;
    }
    const c = root.querySelector<HTMLElement>('[data-carte]');
    if (!c) throw new Error('aucune carte affichée');
    const type = c.dataset.carte as CardType;
    const item = (): Item => findItem(c.dataset.element!)!;
    const element = c.dataset.element ?? '';
    const wrong = options.wrong?.(type, element) ?? false;
    seen++;
    options.seen?.push(type);
    if (type === 'recognize' || type === 'listen') {
      choicesOf(root).find((b) => b.textContent === fr(item().fr))!.click();
    } else if (type === 'translate') {
      choicesOf(root).find((b) => b.textContent === item().en)!.click();
      press(root, 'Valider');
    } else if (type === 'order') {
      for (const w of tokens(item())) {
        [...root.querySelectorAll<HTMLButtonElement>('.banque .mot')].find((x) => x.textContent === w)!.click();
      }
      press(root, 'Valider');
    } else if (type === 'truefalse') {
      const it = item();
      const shown = c.querySelector('.affirmation')!.textContent ?? '';
      const isTrue = isTrueFalseRight({ type, item: it, choices: [shown.replace(/ /g, ' ')] }, true);
      press(root, isTrue ? T.cards.saysTrue : T.cards.saysFalse);
    } else if (type === 'gap') {
      // Le mot attendu : le mot de la phrase d'origine qui manque dans la phrase affichée.
      const gapIndex = holeIndex(c);
      const answer = gapAnswer({ type, item: item(), choices: [], gapIndex }).toLowerCase();
      choicesOf(root).find((b) => (b.textContent ?? '').toLowerCase() === answer)!.click();
    } else if (type === 'spell') {
      for (const letter of spellTarget(spelledItem(c))) {
        [...c.querySelectorAll<HTMLButtonElement>('.lettres .lettre')]
          .find((b) => !b.disabled && (b.textContent ?? '').toLowerCase() === letter)!
          .click();
      }
      press(root, 'Valider');
    } else if (type === 'match') {
      playMatch(root);
    } else if (type === 'memory') {
      await playMemory(root);
    } else if (type === 'scene') {
      // Toutes les répliques, puis « Suivant » (touché plus bas).
      await waitUntil(() => c.querySelector('.scene-suite button') !== null, 'la scène ne finit pas');
    } else if (type === 'hear') {
      const right = fr(patternSentence(element).fr);
      choicesOf(root).find((b) => (b.textContent === right) !== wrong)!.click();
    } else if (type === 'build') {
      // Les étiquettes telles qu'elles sont proposées (sans ponctuation, minuscules sauf I et noms propres).
      const target = patternSentence(element).en.split(' ').map(buildTile);
      const bank = (): HTMLButtonElement[] => [...c.querySelectorAll<HTMLButtonElement>('.banque .mot')];
      // Faux : une seule étiquette, une de celles en trop.
      const words = wrong ? [bank().find((b) => !target.includes(b.textContent ?? ''))!.textContent!] : target;
      for (const w of words) bank().find((b) => b.textContent === w)!.click();
      press(root, T.cards.validate);
    } else if (type === 'reply') {
      const right = replyAnswer(element);
      choicesOf(root).find((b) => (b.textContent === right) !== wrong)!.click();
      press(root, T.cards.validate);
    } else if (type === 'speak') {
      throw new Error('carte « dire » : couper le micro dans ce test');
    }
    // « Suivant » pour découvrir et à la fin d'un jeu ; une bonne réponse passe seule à la suite.
    const kept = root.querySelector('[data-carte]') === c;
    if (kept && buttonsOf(root).some((b) => (b.textContent ?? '').trim() === T.cards.next)) press(root, T.cards.next);
    else if (kept && c.querySelector('.bandeau.etat-juste') === null) {
      throw new Error(`carte « ${type} » sans « Suivant » ni bonne réponse`);
    }
    // La carte suivante (ou la fin) : attendue jusqu'à ce qu'elle soit là, quelle que soit la vitesse de la machine.
    await waitUntil(
      () => root.querySelector('[data-carte]') !== c || root.querySelector('.ecran.fin') !== null,
      `la carte « ${type} » ne laisse pas la place à la suivante`,
    );
  }
  return seen;
}

/** Le rang, dans les mots de la phrase affichée, de celui qui porte le trou (la case vide). */
function holeIndex(card: HTMLElement): number {
  const phrase = card.querySelector('.phrase-trou')!;
  const words: string[] = [''];
  for (const node of phrase.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parts = (node.textContent ?? '').split(' ');
      words[words.length - 1] += parts[0];
      for (const p of parts.slice(1)) words.push(p);
    } else {
      words[words.length - 1] += '\u0000';
    }
  }
  return words.findIndex((w) => w.includes('\u0000'));
}

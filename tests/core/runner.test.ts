import { describe, expect, it } from 'vitest';
import {
  HARD_CAP,
  answer,
  currentCard,
  dropSpeak,
  next,
  ratio,
  skipCard,
  startRunner,
  type RunnerState,
} from '../../src/core/runner';
import { CHOICE_RUN_MAX, CHOICE_SHARE_MAX, GESTURE_OF, type Card, type CardType, type SessionKind, type SessionPlan } from '../../src/core/session';
import type { Item } from '../../src/content/types';

const item = (n: number): Item => ({ id: `i${n}`, en: `word${n}`, fr: `mot${n}`, say: `word${n}`, kind: 'word' });
const card = (n: number, type: CardType): Card => ({ type, item: item(n), choices: [] });
const plan = (cards: Card[], kind: SessionKind = 'lesson'): SessionPlan => ({
  kind,
  scored: true,
  lessonId: null,
  cards,
});

function play(s: RunnerState, outcomes: (c: Card) => boolean): RunnerState {
  let guard = 0;
  while (!s.done && guard++ < 200) {
    const c = currentCard(s)!;
    s = next(answer(s, outcomes(c)));
  }
  return s;
}

/** Une suite de sortes variée (gestes mêlés) : une carte ratée y trouve toujours une place. */
const MIXED: CardType[] = ['recognize', 'order', 'truefalse', 'spell', 'listen', 'build', 'speak', 'gap'];

/** Les règles d'une séance jouée : jamais deux cartes de même sorte à la suite, au plus 3 « choisir » à la suite. */
function checkPlayed(queue: Card[]): void {
  const seq = queue.map((c) => c.type).join(' ');
  let run = 0;
  queue.forEach((c, i) => {
    run = GESTURE_OF[c.type] === 'choisir' ? run + 1 : 0;
    expect(run, seq).toBeLessThanOrEqual(CHOICE_RUN_MAX);
    if (i > 0) expect(c.type, seq).not.toBe(queue[i - 1].type);
  });
}

describe('déroulé', () => {
  it('parcourt toute la séance sans erreur', () => {
    let s = startRunner(plan([card(1, 'discover'), card(2, 'recognize'), card(3, 'listen')]));
    expect(s.shown).toBe(1);
    expect(ratio(s)).toBe(0);
    s = play(s, () => true);
    expect(s.done).toBe(true);
    expect(ratio(s)).toBe(1);
    expect(s.results).toHaveLength(3);
    expect(currentCard(s)).toBeNull();
  });

  it('une séance vide est finie tout de suite', () => {
    const s = startRunner(plan([]));
    expect(s.done).toBe(true);
    expect(ratio(s)).toBe(1);
    expect(s.shown).toBe(0);
  });

  it('une carte discover est toujours juste', () => {
    const s = answer(startRunner(plan([card(1, 'discover')])), false);
    expect(s.results).toEqual([{ itemId: 'i1', type: 'discover', correct: true }]);
  });

  it('ignore un second answer sur la même carte', () => {
    const s0 = startRunner(plan([card(1, 'recognize')]));
    const s1 = answer(s0, false);
    const s2 = answer(s1, true);
    expect(s2).toBe(s1);
    expect(s2.results).toEqual([{ itemId: 'i1', type: 'recognize', correct: false }]);
  });

  it('ignore next avant answer et answer une fois fini', () => {
    const s0 = startRunner(plan([card(1, 'recognize')]));
    expect(next(s0)).toBe(s0);
    const fin = play(s0, () => true);
    expect(answer(fin, true)).toBe(fin);
    expect(next(fin)).toBe(fin);
  });

  it('remet une carte ratée une seule fois, résultat du premier essai', () => {
    let s = startRunner(plan([card(1, 'recognize'), card(2, 'order'), card(3, 'speak')]));
    s = next(answer(s, false));
    expect(s.queue).toHaveLength(4);
    s = next(answer(s, true));
    s = next(answer(s, true));
    expect(currentCard(s)?.item.id).toBe('i1');
    s = next(answer(s, false));
    expect(s.queue).toHaveLength(4);
    expect(s.done).toBe(true);
    expect(s.results).toEqual([
      { itemId: 'i1', type: 'recognize', correct: false },
      { itemId: 'i2', type: 'order', correct: true },
      { itemId: 'i3', type: 'speak', correct: true },
    ]);
  });

  it('une carte remise puis réussie garde le premier résultat faux', () => {
    let essais = 0;
    const s = play(startRunner(plan([card(1, 'translate'), card(2, 'speak'), card(3, 'order')])), (c) => c.type !== 'translate' || ++essais > 1);
    expect(essais).toBe(2);
    expect(s.results[0]).toEqual({ itemId: 'i1', type: 'translate', correct: false });
    expect(s.results.filter((r) => r.itemId === 'i1')).toHaveLength(1);
  });

  it('ne remet jamais discover ni speak', () => {
    let s = startRunner(plan([card(1, 'speak')]));
    s = answer(s, false);
    expect(s.queue).toHaveLength(1);
  });

  it('remet listen et order', () => {
    for (const t of ['listen', 'order'] as const) {
      const s = answer(startRunner(plan([card(1, t), card(2, 'speak'), card(3, 'build'), card(4, 'spell')])), false);
      expect(s.queue).toHaveLength(5);
    }
  });

  it('remet une fois vrai ou faux, mot manquant et épeler, comme reconnaître', () => {
    for (const t of ['truefalse', 'gap', 'spell'] as const) {
      let s = startRunner(plan([card(1, t), card(2, 'speak'), card(3, 'build')]));
      s = next(answer(s, false));
      expect(s.queue.map((c) => c.type)).toEqual([t, 'speak', 'build', t]);
      s = play(s, (c) => c.type !== t);
      expect(s.shown).toBe(4);
      expect(s.results).toEqual([
        { itemId: 'i1', type: t, correct: false },
        { itemId: 'i2', type: 'speak', correct: true },
        { itemId: 'i3', type: 'build', correct: true },
      ]);
    }
  });

  it('les nouvelles cartes notées respectent aussi le plafond de 23', () => {
    const types = ['truefalse', 'spell', 'gap', 'order', 'speak'] as const;
    const cards = Array.from({ length: 20 }, (_, n) => card(n, types[n % 5]));
    expect(play(startRunner(plan(cards, 'daily')), () => false).shown).toBe(HARD_CAP);
  });

  it('un jeu n’est jamais remis et compte toujours comme réussi', () => {
    for (const t of ['match', 'memory'] as const) {
      const s = answer(startRunner(plan([card(1, t)], 'daily')), false);
      expect(s.queue).toHaveLength(1);
      expect(s.results).toEqual([{ itemId: 'i1', type: t, correct: true }]);
      expect(next(s).done).toBe(true);
    }
  });

  it('plafonne à 23 cartes (20 prévues, 3 remises) en séance du jour avec 20 cartes toutes ratées', () => {
    const cards = Array.from({ length: 20 }, (_, n) => card(n, MIXED[n % MIXED.length]));
    const s = play(startRunner(plan(cards, 'daily')), () => false);
    expect(HARD_CAP).toBe(23);
    expect(s.shown).toBe(23);
    expect(s.queue).toHaveLength(23);
    expect(s.results).toHaveLength(20);
    checkPlayed(s.queue);
  });

  it('une élève qui rate tout : la séance finit proprement, les cartes non remises restent comptées fausses', () => {
    const cards = [...Array.from({ length: 20 }, (_, n) => card(n, MIXED[n % MIXED.length])), card(99, 'memory')];
    const s = play(startRunner(plan(cards, 'daily')), () => false);
    expect(s.done).toBe(true);
    expect(s.queue.filter((c) => c.type !== 'memory')).toHaveLength(HARD_CAP);
    expect(s.queue.at(-1)!.type).toBe('memory');
    // Un résultat par carte prévue, au premier essai : faux pour toutes les cartes notées, remises ou non.
    expect(s.results).toHaveLength(21);
    for (const r of s.results.filter((x) => x.type !== 'memory' && x.type !== 'speak')) expect(r.correct).toBe(false);
    expect(new Set(s.results.map((r) => `${r.type}:${r.itemId}`)).size).toBe(21);
  });

  it('une carte ratée revient avant le jeu final : le jeu reste la dernière carte jouée', () => {
    for (const game of ['match', 'memory'] as const) {
      const cards = [card(1, 'order'), card(2, 'truefalse'), card(3, 'spell'), card(4, game)];
      const order: string[] = [];
      const s = play(startRunner(plan(cards, 'daily')), (c) => {
        order.push(`${c.type}:${c.item.id}`);
        return c.item.id !== 'i2';
      });
      expect(order).toEqual(['order:i1', 'truefalse:i2', `spell:i3`, 'truefalse:i2', `${game}:i4`]);
      expect(s.done).toBe(true);
    }
  });

  it('le jeu ne prend aucune place de remise : autant de remises avec et sans jeu', () => {
    /** Nombre de cartes remises quand tout est raté. */
    const requeued = (cards: Card[]): number => {
      const s = play(startRunner(plan(cards, 'daily')), () => false);
      return s.shown - cards.length;
    };
    for (const n of [18, 19, 20, 21, 22, 23, 24]) {
      const scored = Array.from({ length: n }, (_, k) => card(k, MIXED[k % MIXED.length]));
      const withGame = [...scored, card(99, 'match')];
      expect(requeued(withGame), `${n} cartes`).toBe(requeued(scored));
      expect(requeued(scored)).toBe(Math.max(0, HARD_CAP - n));
      // Et le jeu est joué en dernier.
      const order: string[] = [];
      play(startRunner(plan(withGame, 'daily')), (c) => (order.push(c.type), false));
      expect(order.at(-1)).toBe('match');
    }
  });

  it('plafonne aussi en révision, mais pas en leçon', () => {
    const types = ['order', 'spell', 'build'] as const;
    const cards = Array.from({ length: 20 }, (_, n) => card(n, types[n % 3]));
    expect(play(startRunner(plan(cards, 'review')), () => false).shown).toBe(23);
    expect(play(startRunner(plan(cards, 'lesson')), () => false).shown).toBe(40);
  });

  it('skipCard retire la carte courante sans résultat ni remise', () => {
    let s = startRunner(plan([card(1, 'recognize'), card(2, 'gap'), card(3, 'recognize')], 'daily'));
    s = next(answer(s, true));
    expect(currentCard(s)?.item.id).toBe('i2');
    s = skipCard(s);
    expect(s.queue.map((c) => c.item.id)).toEqual(['i1', 'i3']);
    expect(currentCard(s)?.item.id).toBe('i3');
    expect(s.answered).toBe(false);
    expect(s.results).toEqual([{ itemId: 'i1', type: 'recognize', correct: true }]);
    s = next(answer(s, true));
    expect(s.done).toBe(true);
    expect(s.results.map((r) => r.itemId)).toEqual(['i1', 'i3']);
  });

  it('skipCard sur la première carte : la suivante devient courante, rien n’est noté', () => {
    let s = startRunner(plan([card(1, 'gap'), card(2, 'recognize'), card(3, 'listen')], 'daily'));
    s = skipCard(s);
    expect(s.queue.map((c) => c.item.id)).toEqual(['i2', 'i3']);
    expect(currentCard(s)?.item.id).toBe('i2');
    expect(s.index).toBe(0);
    expect(s.results).toEqual([]);
    expect(s.done).toBe(false);
    s = play(s, () => true);
    expect(s.results.map((r) => r.itemId)).toEqual(['i2', 'i3']);
  });

  it('skipCard sur la dernière carte finit la séance ; sans effet après la réponse ou à la fin', () => {
    const last = skipCard(startRunner(plan([card(1, 'spell')])));
    expect(last.done).toBe(true);
    expect(last.results).toEqual([]);
    expect(ratio(last)).toBe(1);
    const answered = answer(startRunner(plan([card(1, 'spell'), card(2, 'gap')])), false);
    expect(skipCard(answered)).toBe(answered);
    expect(skipCard(last)).toBe(last);
  });

  it('dropSpeak retire les cartes speak restantes', () => {
    let s = startRunner(plan([card(1, 'recognize'), card(2, 'speak'), card(3, 'speak')]));
    s = dropSpeak(s);
    expect(s.queue.map((c) => c.type)).toEqual(['recognize']);
    s = next(answer(s, true));
    expect(s.done).toBe(true);
  });

  it('dropSpeak sur la carte speak courante passe à la suivante', () => {
    let s = startRunner(plan([card(1, 'speak'), card(2, 'speak')]));
    s = dropSpeak(s);
    expect(s.done).toBe(true);
    expect(s.results).toHaveLength(0);
    let t = startRunner(plan([card(1, 'recognize'), card(2, 'speak')]));
    t = next(answer(t, true));
    expect(currentCard(t)?.type).toBe('speak');
    t = dropSpeak(t);
    expect(t.done).toBe(true);
  });

  it('ratio progresse avec les cartes terminées', () => {
    let s = startRunner(plan([card(1, 'discover'), card(2, 'discover')]));
    s = next(answer(s, true));
    expect(ratio(s)).toBe(0.5);
  });

  it('ne modifie jamais l état reçu', () => {
    const s0 = startRunner(plan([card(1, 'recognize'), card(2, 'speak'), card(3, 'order')]));
    const copy = JSON.stringify(s0);
    const s1 = answer(s0, false);
    const s2 = next(s1);
    dropSpeak(s2);
    next(s0);
    expect(JSON.stringify(s0)).toBe(copy);
    expect(s1.queue).not.toBe(s0.queue);
    expect(s1.results).not.toBe(s0.results);
  });
});

describe('écouter la scène, comprendre, fabriquer, répondre', () => {
  it('une carte scène est toujours juste et jamais remise, comme découvrir', () => {
    const s = answer(startRunner(plan([card(1, 'scene')], 'daily')), false);
    expect(s.results).toEqual([{ itemId: 'i1', type: 'scene', correct: true }]);
    expect(s.queue).toHaveLength(1);
    expect(next(s).done).toBe(true);
  });

  it('comprendre, fabriquer et répondre sont remises une fois, résultat du premier essai', () => {
    for (const t of ['hear', 'build', 'reply'] as const) {
      let s = startRunner(plan([card(1, t), card(2, 'speak'), card(3, 'order')], 'daily'));
      s = next(answer(s, false));
      expect(s.queue.map((c) => c.type)).toEqual([t, 'speak', 'order', t]);
      s = play(s, (c) => c.type !== t);
      expect(s.shown).toBe(4);
      expect(s.results).toEqual([
        { itemId: 'i1', type: t, correct: false },
        { itemId: 'i2', type: 'speak', correct: true },
        { itemId: 'i3', type: 'order', correct: true },
      ]);
    }
  });

  it('elles respectent le plafond de 23', () => {
    const types = ['hear', 'build', 'speak', 'reply', 'order'] as const;
    const cards = Array.from({ length: 20 }, (_, n) => card(n, types[n % 5]));
    expect(play(startRunner(plan(cards, 'daily')), () => false).shown).toBe(HARD_CAP);
  });
});

describe('remise des cartes ratées : quatre cartes plus loin, sans casser la variété', () => {
  /** Les sortes de la file, dans l'ordre. */
  const typesOf = (s: RunnerState): string[] => s.queue.map((c) => `${c.type}:${c.item.id}`);

  it('une carte ratée revient quatre cartes plus loin, jamais en bloc à la fin', () => {
    const cards = [card(1, 'recognize'), card(2, 'order'), card(3, 'speak'), card(4, 'spell'), card(5, 'build'), card(6, 'gap'), card(7, 'speak')];
    const s = answer(startRunner(plan(cards, 'daily')), false);
    expect(typesOf(s)).toEqual(['recognize:i1', 'order:i2', 'speak:i3', 'spell:i4', 'recognize:i1', 'build:i5', 'gap:i6', 'speak:i7']);
  });

  it('la place est décalée (au plus de 2) pour ne pas coller deux cartes de même sorte', () => {
    // Quatre cartes plus loin, la carte remise toucherait une autre carte reconnaître : décalée d'une place.
    const cards = [card(1, 'recognize'), card(2, 'order'), card(3, 'speak'), card(4, 'spell'), card(5, 'recognize'), card(6, 'build'), card(7, 'speak'), card(8, 'order')];
    const s = answer(startRunner(plan(cards, 'daily')), false);
    const q = s.queue;
    const at = q.findIndex((c, i) => i > 0 && c.item.id === 'i1');
    expect(Math.abs(at - 4)).toBeLessThanOrEqual(2);
    checkPlayed(q);
  });

  it('jamais une quatrième carte « choisir » à la suite', () => {
    // Quatre cartes plus loin, il y a déjà trois « choisir » à la suite : la carte va ailleurs, au plus 2 places plus loin.
    const cards = [card(1, 'recognize'), card(2, 'order'), card(3, 'truefalse'), card(4, 'listen'), card(5, 'gap'), card(6, 'spell'), card(7, 'speak'), card(8, 'build'), card(9, 'order')];
    const s = answer(startRunner(plan(cards, 'daily')), false);
    expect(s.queue).toHaveLength(10);
    checkPlayed(s.queue);
  });

  it('peu de cartes restantes : juste avant le jeu final ; le jeu du milieu n’est jamais déplacé ni remis', () => {
    const cards = [card(1, 'order'), card(2, 'memory'), card(3, 'recognize'), card(4, 'match')];
    let s = startRunner(plan(cards, 'daily'));
    s = next(answer(s, false));
    expect(typesOf(s)).toEqual(['order:i1', 'memory:i2', 'recognize:i3', 'order:i1', 'match:i4']);
    s = next(answer(s, false));
    expect(s.queue).toHaveLength(5);
  });

  it('aucune place possible : la carte n’est pas remise (la variété passe avant)', () => {
    // Seule place avant le jeu : entre deux cartes « choisir » qui font déjà une suite de trois avec elle.
    const cards = [card(1, 'recognize'), card(2, 'truefalse'), card(3, 'listen'), card(4, 'memory')];
    const s = answer(startRunner(plan(cards, 'daily')), false);
    expect(s.queue).toHaveLength(4);
    expect(s.results).toEqual([{ itemId: 'i1', type: 'recognize', correct: false }]);
  });

  it('une carte « choisir » n’est remise que si la part de « choisir » reste sous 55 % (ou sous celle du plan)', () => {
    // Plan à 50 % : remettre la carte reconnaître donnerait 3 sur 5.
    const cards = [card(1, 'recognize'), card(2, 'order'), card(3, 'speak'), card(4, 'truefalse')];
    const s = answer(startRunner(plan(cards, 'daily')), false);
    expect(s.queue).toHaveLength(4);
    expect(CHOICE_SHARE_MAX).toBe(0.55);
    // Une carte « assembler » ratée revient, elle.
    const t = next(answer(next(answer(startRunner(plan(cards, 'daily')), true)), false));
    expect(t.queue).toHaveLength(5);
  });

  it('une séance entière toute ratée : la séance jouée garde les règles de variété', () => {
    for (let shift = 0; shift < MIXED.length; shift++) {
      const cards = Array.from({ length: 18 }, (_, n) => card(n, MIXED[(n + shift) % MIXED.length]));
      const s = play(startRunner(plan([...cards, card(99, 'match')], 'daily')), () => false);
      checkPlayed(s.queue);
      expect(s.queue.at(-1)?.type).toBe('match');
    }
  });
});

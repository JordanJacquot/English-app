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
import type { Card, CardType, SessionKind, SessionPlan } from '../../src/core/session';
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
    let s = startRunner(plan([card(1, 'recognize'), card(2, 'recognize')]));
    s = next(answer(s, false));
    expect(s.queue).toHaveLength(3);
    s = next(answer(s, true));
    expect(currentCard(s)?.item.id).toBe('i1');
    s = next(answer(s, false));
    expect(s.queue).toHaveLength(3);
    expect(s.done).toBe(true);
    expect(s.results).toEqual([
      { itemId: 'i1', type: 'recognize', correct: false },
      { itemId: 'i2', type: 'recognize', correct: true },
    ]);
  });

  it('une carte remise puis réussie garde le premier résultat faux', () => {
    let essais = 0;
    const s = play(startRunner(plan([card(1, 'translate')])), () => ++essais > 1);
    expect(essais).toBe(2);
    expect(s.results).toEqual([{ itemId: 'i1', type: 'translate', correct: false }]);
  });

  it('ne remet jamais discover ni speak', () => {
    let s = startRunner(plan([card(1, 'speak')]));
    s = answer(s, false);
    expect(s.queue).toHaveLength(1);
  });

  it('remet listen et order', () => {
    for (const t of ['listen', 'order'] as const) {
      const s = answer(startRunner(plan([card(1, t)])), false);
      expect(s.queue).toHaveLength(2);
    }
  });

  it('remet une fois vrai ou faux, mot manquant et épeler, comme reconnaître', () => {
    for (const t of ['truefalse', 'gap', 'spell'] as const) {
      let s = startRunner(plan([card(1, t), card(2, 'recognize')]));
      s = next(answer(s, false));
      expect(s.queue.map((c) => c.type)).toEqual([t, 'recognize', t]);
      s = play(s, (c) => c.type === 'recognize');
      expect(s.shown).toBe(3);
      expect(s.results).toEqual([
        { itemId: 'i1', type: t, correct: false },
        { itemId: 'i2', type: 'recognize', correct: true },
      ]);
    }
  });

  it('les nouvelles cartes notées respectent aussi le plafond de 26', () => {
    const types = ['truefalse', 'gap', 'spell'] as const;
    const cards = Array.from({ length: 20 }, (_, n) => card(n, types[n % 3]));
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

  it('plafonne à 26 cartes en séance du jour avec 20 cartes toutes ratées', () => {
    const cards = Array.from({ length: 20 }, (_, n) => card(n, 'recognize'));
    const s = play(startRunner(plan(cards, 'daily')), () => false);
    expect(HARD_CAP).toBe(26);
    expect(s.shown).toBe(26);
    expect(s.queue).toHaveLength(26);
    expect(s.results).toHaveLength(20);
  });

  it('une carte ratée revient avant le jeu final : le jeu reste la dernière carte jouée', () => {
    for (const game of ['match', 'memory'] as const) {
      const cards = [card(1, 'recognize'), card(2, 'truefalse'), card(3, 'gap'), card(4, game)];
      const order: string[] = [];
      const s = play(startRunner(plan(cards, 'daily')), (c) => {
        order.push(`${c.type}:${c.item.id}`);
        return c.item.id !== 'i2';
      });
      expect(order).toEqual(['recognize:i1', 'truefalse:i2', `gap:i3`, 'truefalse:i2', `${game}:i4`]);
      expect(s.done).toBe(true);
    }
  });

  it('le jeu ne prend aucune place de remise : autant de remises avec et sans jeu', () => {
    /** Nombre de cartes remises quand tout est raté. */
    const requeued = (cards: Card[]): number => {
      const s = play(startRunner(plan(cards, 'daily')), () => false);
      return s.shown - cards.length;
    };
    for (const n of [20, 21, 22, 23, 24, 25, 26]) {
      const scored = Array.from({ length: n }, (_, k) => card(k, k % 2 === 0 ? 'recognize' : 'gap'));
      const withGame = [...scored, card(99, 'match')];
      expect(requeued(withGame), `${n} cartes`).toBe(requeued(scored));
      expect(requeued(scored)).toBe(HARD_CAP - n);
      // Et le jeu est joué en dernier.
      const order: string[] = [];
      play(startRunner(plan(withGame, 'daily')), (c) => (order.push(c.type), false));
      expect(order.at(-1)).toBe('match');
    }
  });

  it('plafonne aussi en révision, mais pas en leçon', () => {
    const cards = Array.from({ length: 20 }, (_, n) => card(n, 'recognize'));
    expect(play(startRunner(plan(cards, 'review')), () => false).shown).toBe(26);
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
    const s0 = startRunner(plan([card(1, 'recognize'), card(2, 'speak')]));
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
      let s = startRunner(plan([card(1, t), card(2, 'recognize')], 'daily'));
      s = next(answer(s, false));
      expect(s.queue.map((c) => c.type)).toEqual([t, 'recognize', t]);
      s = play(s, (c) => c.type === 'recognize');
      expect(s.shown).toBe(3);
      expect(s.results).toEqual([
        { itemId: 'i1', type: t, correct: false },
        { itemId: 'i2', type: 'recognize', correct: true },
      ]);
    }
  });

  it('elles respectent le plafond de 26', () => {
    const types = ['hear', 'build', 'reply'] as const;
    const cards = Array.from({ length: 20 }, (_, n) => card(n, types[n % 3]));
    expect(play(startRunner(plan(cards, 'daily')), () => false).shown).toBe(HARD_CAP);
  });
});

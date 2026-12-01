import { describe, expect, it } from 'vitest';
import {
  ENABLED_TYPES,
  INTRO_TYPES,
  MATCH_PAIRS,
  MATCH_UNLOCK,
  MEMORY_PAIRS,
  MEMORY_UNLOCK,
  UNSCORED,
  canSpell,
  gameCard,
  gapAnswer,
  gapCandidates,
  gapCard,
  isTrueFalseRight,
  spellCard,
  spellTarget,
  trueFalseCard,
} from '../../src/core/exercises';
import { allLessons, lessonOf, tokens } from '../../src/content';
import type { Item } from '../../src/content/types';
import { emptyProgress, type Progress } from '../../src/core/progress';
import { seeded } from '../helpers/rng';

const lessons = allLessons();
const program: Item[] = lessons.flatMap((l) => l.items);
const words = program.filter((i) => i.kind === 'word');
const phrases = program.filter((i) => i.kind === 'phrase');
const norm = (t: string): string => t.trim().toLowerCase();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

const fake = (en: string, kind: Item['kind'] = 'phrase'): Item => ({ id: `faux-${en}`, en, fr: 'faux', say: 'faux', kind });

/** Une progression où les éléments donnés sont appris. */
function learning(items: Item[]): Progress {
  const p = emptyProgress();
  for (const item of items) p.items[item.id] = { level: 2, due: '2026-12-05', known: false };
  return p;
}

describe('constantes', () => {
  it('les cartes non notées, les écrans de présentation et les seuils', () => {
    expect([...UNSCORED].sort()).toEqual(['discover', 'match', 'memory', 'speak']);
    expect([...INTRO_TYPES].sort()).toEqual(['dialogue', 'gap', 'match', 'memory', 'spell', 'truefalse']);
    expect([MATCH_PAIRS, MEMORY_PAIRS, MATCH_UNLOCK, MEMORY_UNLOCK]).toEqual([5, 4, 12, 8]);
  });

  it('ouverts : les trois cartes notées dont les écrans sont faits, pas encore les jeux', () => {
    expect(ENABLED_TYPES).toEqual(['truefalse', 'gap', 'spell']);
  });
});

describe('vrai ou faux', () => {
  it('pour chaque élément : sa traduction, ou celle d’un autre élément de même leçon, de même sorte et d’un autre sens', () => {
    for (const item of program) {
      const lesson = lessonOf(item.id)!;
      for (const seed of SEEDS) {
        const card = trueFalseCard(item, seeded(seed));
        expect(card.type).toBe('truefalse');
        expect(card.item).toBe(item);
        expect(card.choices).toHaveLength(1);
        const shown = card.choices[0];
        const isTrue = shown === item.fr;
        if (!isTrue) {
          const from = lesson.items.filter((o) => o.fr === shown);
          expect(from.length).toBeGreaterThan(0);
          for (const o of from) {
            expect(o.kind).toBe(item.kind);
            expect(norm(o.en)).not.toBe(norm(item.en));
          }
          expect(norm(shown)).not.toBe(norm(item.fr));
        }
        expect(isTrueFalseRight(card, true)).toBe(isTrue);
        expect(isTrueFalseRight(card, false)).toBe(!isTrue);
      }
    }
  });

  it('juste à peu près une fois sur deux', () => {
    let right = 0;
    const rng = seeded(11);
    for (let n = 0; n < 400; n++) {
      const item = program[n % program.length];
      if (trueFalseCard(item, rng).choices[0] === item.fr) right++;
    }
    expect(right).toBeGreaterThan(140);
    expect(right).toBeLessThan(260);
  });

  it('sans autre sens possible : montre la vraie traduction, sans planter', () => {
    const alone = fake('Zorglub', 'word');
    for (const seed of SEEDS) {
      const card = trueFalseCard(alone, seeded(seed));
      expect(card.choices).toEqual([alone.fr]);
      expect(isTrueFalseRight(card, true)).toBe(true);
    }
  });
});

describe('mot manquant', () => {
  it('les mots candidats : un mot du programme, présent une seule fois, ponctuation et casse ignorées', () => {
    const fine = program.find((i) => i.en === 'I am fine.')!;
    expect(gapCandidates(fine).map((i) => tokens(fine)[i])).toContain('fine.');
    expect(gapCandidates(fake('Zzz qqq.'))).toEqual([]);
    expect(gapCandidates(fake('Fine, fine.'))).toEqual([]);
    expect(gapCandidates(fake('Hello, zzz!'))).toEqual([0]);
    expect(gapCandidates(words.find((w) => w.en === 'Hello')!)).toEqual([]);
  });

  it('pour chaque phrase : null, ou 3 choix distincts dont un seul redonne la phrase', () => {
    let made = 0;
    for (const item of phrases) {
      const cands = gapCandidates(item);
      for (const seed of SEEDS) {
        const card = gapCard(item, seeded(seed));
        if (cands.length === 0) {
          expect(card).toBeNull();
          continue;
        }
        if (card === null) continue;
        made++;
        expect(card.type).toBe('gap');
        expect(card.item).toBe(item);
        expect(cands).toContain(card.gapIndex);
        expect(card.choices).toHaveLength(3);
        expect(new Set(card.choices.map(norm)).size).toBe(3);
        const answer = gapAnswer(card);
        expect(card.choices).toContain(answer);
        const toks = tokens(item);
        const rebuilt = card.choices.filter(
          (c) => toks.map((t, i) => (i === card.gapIndex ? t.replace(answer, c) : t)).join(' ') === item.en,
        );
        expect(rebuilt).toEqual([answer]);
        // Le mot attendu garde la casse de la phrase, sans sa ponctuation.
        expect(toks[card.gapIndex!]).toContain(answer);
        expect(answer).toMatch(/^[\p{L}][\p{L}']*$/u);
        // Les autres : des mots seuls du programme, absents de la phrase, jamais de même sens que le mot attendu.
        const meaning = words.filter((w) => norm(w.en) === norm(answer)).map((w) => norm(w.fr));
        const inPhrase = toks.map((t) => norm(t.replace(/[^\p{L}']/gu, '')));
        for (const c of card.choices.filter((x) => x !== answer)) {
          expect(c).not.toContain(' ');
          const source = words.filter((w) => norm(w.en.replace(/[^\p{L}' ]/gu, '')) === norm(c));
          expect(source.length).toBeGreaterThan(0);
          expect(inPhrase).not.toContain(norm(c));
          for (const w of source) expect(meaning).not.toContain(norm(w.fr));
          // Même casse de la première lettre que le mot attendu : la casse ne trahit pas la réponse.
          const upper = (s: string): boolean => s[0] !== s[0].toLowerCase();
          expect(upper(c)).toBe(upper(answer));
        }
      }
    }
    expect(made).toBeGreaterThan(phrases.length);
  });

  it('les deux autres choix viennent de la même leçon quand elle en a assez', () => {
    const fine = program.find((i) => i.en === 'I am fine.')!;
    const lessonWords = lessonOf(fine.id)!.items.filter((i) => i.kind === 'word').map((i) => norm(i.en));
    for (const seed of SEEDS) {
      const card = gapCard(fine, seeded(seed))!;
      for (const c of card.choices.filter((x) => x !== gapAnswer(card))) expect(lessonWords).toContain(norm(c));
    }
  });

  it('une phrase sans mot du programme ne reçoit jamais de carte', () => {
    for (const seed of SEEDS) expect(gapCard(fake('Zzz qqq.'), seeded(seed))).toBeNull();
  });
});

describe('épeler', () => {
  it('seulement les mots de 3 à 10 lettres, faits de lettres, d’espaces et d’apostrophes', () => {
    const w = (en: string): Item => fake(en, 'word');
    expect(canSpell(w('Hello'))).toBe(true);
    expect(canSpell(w('Thank you'))).toBe(true);
    expect(canSpell(w("Don't"))).toBe(true);
    expect(canSpell(w('Cat'))).toBe(true);
    expect(canSpell(w('OK'))).toBe(false);
    expect(canSpell(w('Help!'))).toBe(false);
    expect(canSpell(w('Good evening'))).toBe(false);
    expect(canSpell(w('Wednesdays'))).toBe(true);
    expect(canSpell(w('Wednesdayss'))).toBe(false);
    expect(canSpell(fake('I am'))).toBe(false);
    expect(canSpell(fake('Hello'))).toBe(false);
  });

  it('les lettres attendues, en minuscules, sans espace ni apostrophe', () => {
    expect(spellTarget(fake('Thank you', 'word'))).toEqual([...'thankyou']);
    expect(spellTarget(fake("Don't", 'word'))).toEqual([...'dont']);
  });

  it('pour chaque mot épelable : toutes les lettres attendues et exactement 2 lettres absentes du mot', () => {
    const spellable = words.filter(canSpell);
    expect(spellable.length).toBeGreaterThan(50);
    for (const item of spellable) {
      for (const seed of SEEDS) {
        const card = spellCard(item, seeded(seed));
        expect(card.type).toBe('spell');
        expect(card.item).toBe(item);
        const target = spellTarget(item);
        expect(card.choices).toHaveLength(target.length + 2);
        const rest = [...card.choices];
        for (const letter of target) {
          const at = rest.indexOf(letter);
          expect(at).toBeGreaterThanOrEqual(0);
          rest.splice(at, 1);
        }
        expect(rest).toHaveLength(2);
        expect(new Set(rest).size).toBe(2);
        for (const extra of rest) {
          expect(extra).toMatch(/^[a-z]$/);
          expect(target).not.toContain(extra);
        }
      }
    }
  });

  it('les tuiles changent d’ordre d’un tirage à l’autre', () => {
    const item = words.find((w) => w.en === 'Hello')!;
    const orders = new Set(SEEDS.map((s) => spellCard(item, seeded(s)).choices.join('')));
    expect(orders.size).toBeGreaterThan(1);
  });
});

describe('jeu du jour', () => {
  const fits = (i: Item): boolean => i.kind === 'word' && i.en.length <= 16 && i.fr.length <= 16;

  function checkGroup(card: NonNullable<ReturnType<typeof gameCard>>, size: number): void {
    const group = card.group!;
    expect(group).toHaveLength(size);
    expect(card.item).toBe(group[0]);
    expect(card.choices).toEqual([]);
    expect(group.every(fits)).toBe(true);
    expect(new Set(group.map((i) => i.id)).size).toBe(size);
    expect(new Set(group.map((i) => norm(i.en))).size).toBe(size);
    expect(new Set(group.map((i) => norm(i.fr))).size).toBe(size);
  }

  it('rien sous le seuil des paires cachées', () => {
    const p = learning(words.slice(0, MEMORY_UNLOCK - 1));
    for (const day of [1, 2, 3]) expect(gameCard(p, words.slice(0, 4), day, seeded(1))).toBeNull();
    expect(gameCard(emptyProgress(), [], 1, seeded(1))).toBeNull();
  });

  it('entre 8 et 11 éléments appris : toujours les paires cachées, 4 paires', () => {
    for (const n of [MEMORY_UNLOCK, MATCH_UNLOCK - 1]) {
      const p = learning(words.slice(0, n));
      for (const day of [1, 2, 3, 4]) {
        const card = gameCard(p, [], day, seeded(day))!;
        expect(card.type).toBe('memory');
        checkGroup(card, MEMORY_PAIRS);
      }
    }
  });

  it('à partir de 12 : relier les jours impairs, paires cachées les jours pairs', () => {
    const p = learning(words.slice(0, 30));
    for (const day of [1, 2, 3, 4, 5, 6]) {
      for (const seed of SEEDS) {
        const card = gameCard(p, [], day, seeded(seed))!;
        expect(card.type).toBe(day % 2 === 1 ? 'match' : 'memory');
        checkGroup(card, day % 2 === 1 ? MATCH_PAIRS : MEMORY_PAIRS);
        for (const i of card.group!) expect(p.items[i.id]).toBeDefined();
      }
    }
  });

  it('les mots de la séance d’abord, sans les phrases', () => {
    const p = learning(program.slice(0, 40));
    const session = [...phrases.slice(0, 3), ...words.slice(20, 27)];
    for (const seed of SEEDS) {
      const card = gameCard(p, session, 1, seeded(seed))!;
      expect(card.type).toBe('match');
      checkGroup(card, MATCH_PAIRS);
      for (const i of card.group!) expect(words.slice(20, 27)).toContain(i);
    }
  });

  it('peu de mots de la séance : complété au hasard parmi les appris', () => {
    const p = learning(words.slice(0, 30));
    const card = gameCard(p, [words[0], phrases[0]], 1, seeded(3))!;
    checkGroup(card, MATCH_PAIRS);
    expect(card.group).toContain(words[0]);
  });

  it('sans assez de mots pour relier : les paires cachées ; sans assez pour aucun : rien', () => {
    const someWords = words.filter(fits).slice(0, MEMORY_PAIRS);
    const p = learning([...phrases.slice(0, 10), ...someWords]);
    const card = gameCard(p, [], 1, seeded(1))!;
    expect(card.type).toBe('memory');
    checkGroup(card, MEMORY_PAIRS);
    const poor = learning([...phrases.slice(0, 10), ...someWords.slice(0, MEMORY_PAIRS - 1)]);
    expect(gameCard(poor, [], 1, seeded(1))).toBeNull();
    expect(gameCard(poor, [], 2, seeded(1))).toBeNull();
  });

  it('seulement les jeux permis : l’autre est essayé, null si aucun permis ne peut être rempli', () => {
    const p = learning(words.slice(0, 30));
    for (const day of [1, 2]) {
      expect(gameCard(p, [], day, seeded(1), ['match'])!.type).toBe('match');
      expect(gameCard(p, [], day, seeded(1), ['memory'])!.type).toBe('memory');
      expect(gameCard(p, [], day, seeded(1), [])).toBeNull();
    }
    // Relier seul permis mais pas encore ouvert (moins de 12 appris) : rien, jamais les paires cachées.
    expect(gameCard(learning(words.slice(0, 10)), [], 2, seeded(1), ['match'])).toBeNull();
    // Relier seul permis, ouvert, mais seulement 4 mots utilisables : rien.
    const someWords = words.filter(fits).slice(0, MEMORY_PAIRS);
    expect(gameCard(learning([...phrases.slice(0, 10), ...someWords]), [], 1, seeded(1), ['match'])).toBeNull();
  });

  it('jamais deux traductions ni deux mots anglais pareils', () => {
    const twins: Item[] = [
      { id: 'x1', en: 'Hi', fr: 'Bonjour', say: 'haï', kind: 'word' },
      { id: 'x2', en: 'hello', fr: 'Coucou', say: 'hèlô', kind: 'word' },
    ];
    const p = learning(words.slice(0, 30));
    for (const seed of SEEDS) checkGroup(gameCard(p, [...twins, ...words.slice(0, 6)], 1, seeded(seed))!, MATCH_PAIRS);
  });

  it('les mots trop longs pour un téléphone sont écartés', () => {
    const long: Item = { id: 'long', en: 'Supercalifragilistic', fr: 'Mot', say: 'x', kind: 'word' };
    const p = learning(words.slice(0, 30));
    for (const seed of SEEDS) expect(gameCard(p, [long], 1, seeded(seed))!.group).not.toContain(long);
  });
});

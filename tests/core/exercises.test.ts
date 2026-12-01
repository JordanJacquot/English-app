import { describe, expect, it } from 'vitest';
import {
  INTRO_TYPES,
  MATCH_PAIRS,
  MATCH_UNLOCK,
  MEMORY_PAIRS,
  MEMORY_UNLOCK,
  CONFUSABLE,
  PROPER_NAMES,
  UNSCORED,
  buildCard,
  buildCardAt,
  buildTarget,
  buildTile,
  canBuildAt,
  canHear,
  hearCardAt,
  canSpell,
  gameCard,
  gapAnswer,
  gapCandidates,
  gapCard,
  hearCard,
  isBuildRight,
  isTrueFalseRight,
  replyCard,
  replyRight,
  replyTurns,
  sceneCard,
  spellCard,
  spellTarget,
  trueFalseCard,
} from '../../src/core/exercises';
import { allLessons, lessonOf, tokens } from '../../src/content';
import type { Item } from '../../src/content/types';
import { emptyProgress, type Progress } from '../../src/core/progress';
import { PATTERNS, sentence } from '../../src/content/patterns';
import type { Pattern } from '../../src/content/patterns/types';
import { DIALOGUES } from '../../src/content/dialogues';
import { seeded } from '../helpers/rng';

const lessons = allLessons();
const program: Item[] = lessons.flatMap((l) => l.items);
const words = program.filter((i) => i.kind === 'word');
const phrases = program.filter((i) => i.kind === 'phrase');
const norm = (t: string): string => t.trim().toLowerCase();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/** Le français normalisé comme pour la règle du mot manquant : minuscules, sans accents, sans ponctuation. */
const frWords = (t: string): string[] =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '');
const key = (en: string): string => norm(en.replace(/[^\p{L}' ]/gu, ''));
const partners = (en: string): string[] =>
  CONFUSABLE.flatMap(([a, b]) => (a === key(en) ? [b] : b === key(en) ? [a] : []));
const familyOf = (w: string): string | null =>
  Object.entries(PROPER_NAMES).find(([, list]) => list.some((x) => norm(x) === norm(w)))?.[0] ?? null;
const PROPER = Object.values(PROPER_NAMES).flat().map(norm);

const fake = (en: string, kind: Item['kind'] = 'phrase'): Item => ({ id: `faux-${en}`, en, fr: 'faux', say: 'faux', kind });

/** Une progression où les éléments donnés sont appris. */
function learning(items: Item[]): Progress {
  const p = emptyProgress();
  for (const item of items) p.items[item.id] = { level: 2, due: '2026-12-05', known: false, misses: 0, last: null };
  return p;
}

describe('constantes', () => {
  it('les cartes non notées, les écrans de présentation et les seuils', () => {
    expect([...UNSCORED].sort()).toEqual(['discover', 'match', 'memory', 'speak']);
    expect([...INTRO_TYPES].sort()).toEqual([
      'build',
      'dialogue',
      'gap',
      'hear',
      'match',
      'memory',
      'reply',
      'spell',
      'truefalse',
    ]);
    expect([MATCH_PAIRS, MEMORY_PAIRS, MATCH_UNLOCK, MEMORY_UNLOCK]).toEqual([5, 4, 5, 4]);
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

  it('le faux français ne vient jamais du partenaire d’une paire qu’on confond (OK et Yes, Like et Love...)', () => {
    let checked = 0;
    for (const item of program) {
      if (partners(item.en).length === 0) continue;
      for (const seed of [...SEEDS, 9, 10, 11, 12, 13, 14, 15, 16]) {
        const shown = trueFalseCard(item, seeded(seed)).choices[0];
        if (shown === item.fr) continue;
        checked++;
        const from = lessonOf(item.id)!.items.filter((o) => o.fr === shown).map((o) => key(o.en));
        for (const partner of partners(item.en)) expect(from, item.en).not.toContain(partner);
      }
    }
    expect(checked).toBeGreaterThan(10);
    const ok = words.find((w) => w.en === 'OK')!;
    const yes = words.find((w) => w.en === 'Yes')!;
    for (let seed = 1; seed <= 40; seed++) {
      expect(trueFalseCard(ok, seeded(seed)).choices[0]).not.toBe(yes.fr);
      expect(trueFalseCard(yes, seeded(seed)).choices[0]).not.toBe(ok.fr);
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
    /** Les phrases qui ont un mot candidat mais aucun trou qu'on puisse remplir honnêtement. */
    const refused = new Set<string>();
    for (const item of phrases) {
      const cands = gapCandidates(item);
      for (const seed of SEEDS) {
        const card = gapCard(item, seeded(seed));
        if (cands.length === 0) {
          expect(card).toBeNull();
          continue;
        }
        if (card === null) {
          refused.add(item.en);
          continue;
        }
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
    // Avec un candidat mais sans carte : un nom propre sans assez d'autres de sa famille (I, France, French).
    expect([...refused].sort()).toEqual(['I am French.', 'I am from France.', 'I have a reservation.']);
    const withCandidate = phrases.filter((i) => gapCandidates(i).length > 0);
    expect(made).toBe((withCandidate.length - refused.size) * SEEDS.length);
  });

  it('noms propres : jamais en minuscules, jamais contre un mot ordinaire ; contre la même famille seulement', () => {
    expect(PROPER_NAMES.day).toHaveLength(7);
    expect(PROPER_NAMES.month).toHaveLength(12);
    for (const w of ['I', 'France', 'French', 'English', 'London', 'Monday']) expect(familyOf(w)).not.toBeNull();
    let properAnswers = 0;
    for (const item of phrases) {
      for (const seed of SEEDS) {
        const card = gapCard(item, seeded(seed));
        if (card === null) continue;
        const answer = gapAnswer(card);
        const family = familyOf(answer);
        for (const c of card.choices) {
          // Un nom propre garde toujours sa majuscule.
          if (PROPER.includes(norm(c))) expect(c[0], c).toBe(c[0].toUpperCase());
        }
        for (const c of card.choices.filter((x) => x !== answer)) {
          expect(familyOf(c), `${item.en} : ${c}`).toBe(family);
        }
        if (family !== null) properAnswers++;
      }
    }
    expect(properAnswers).toBeGreaterThan(0);
  });

  it('jamais deux bonnes réponses : ni un mot dont le français est dans la traduction, ni une paire qu’on confond', () => {
    let checked = 0;
    for (const item of phrases) {
      const translation = frWords(item.fr);
      const joined = ` ${translation.join(' ')} `;
      for (const seed of SEEDS) {
        const card = gapCard(item, seeded(seed));
        if (card === null) continue;
        const answer = gapAnswer(card);
        for (const c of card.choices.filter((x) => x !== answer)) {
          checked++;
          for (const w of words.filter((x) => key(x.en) === norm(c))) {
            const f = frWords(w.fr);
            expect(joined.includes(` ${f.join(' ')} `), `${item.en} : ${c} (${w.fr})`).toBe(false);
            for (const part of f.filter((x) => x.length > 3)) expect(translation, `${item.en} : ${c}`).not.toContain(part);
          }
          expect(partners(answer), `${item.en} : ${c}`).not.toContain(norm(c));
        }
      }
    }
    expect(checked).toBeGreaterThan(phrases.length);
    // Les cas relevés en relecture.
    const mean = phrases.find((i) => i.en === 'What does it mean?')!;
    const likeDogs = phrases.find((i) => i.en === 'I like dogs.')!;
    const likeCold = phrases.find((i) => i.en === "I don't like the cold.")!;
    for (let seed = 1; seed <= 30; seed++) {
      expect(gapCard(mean, seeded(seed))?.choices ?? []).not.toContain('say');
      for (const p of [likeDogs, likeCold]) {
        const card = gapCard(p, seeded(seed));
        if (card && gapAnswer(card) === 'like') expect(card.choices).not.toContain('love');
      }
    }
  });

  it('les paires qu’on confond', () => {
    const pairs = CONFUSABLE.map(([a, b]) => [a, b].sort().join('/'));
    expect(pairs).toContain('like/love');
    expect(pairs).toContain('ok/yes');
    for (const [a, b] of CONFUSABLE) {
      expect(a).toBe(norm(a));
      expect(b).toBe(norm(b));
    }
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

  const usable = (): Item[] => words.filter(fits);

  it('rien sous le seuil des paires cachées, appris et mots de la séance comptés ensemble', () => {
    const few = usable().slice(0, MEMORY_UNLOCK - 1);
    for (const day of [1, 2, 3]) {
      expect(gameCard(learning(few), [], day, seeded(1))).toBeNull();
      expect(gameCard(emptyProgress(), few, day, seeded(1))).toBeNull();
      expect(gameCard(learning(few.slice(0, 1)), few.slice(1), day, seeded(1))).toBeNull();
    }
    expect(gameCard(emptyProgress(), [], 1, seeded(1))).toBeNull();
  });

  it('4 mots utilisables : toujours les paires cachées, 4 paires, même découverts dans la séance', () => {
    const four = usable().slice(0, MEMORY_UNLOCK);
    for (const day of [1, 2, 3, 4]) {
      for (const card of [
        gameCard(learning(four), [], day, seeded(day))!,
        gameCard(emptyProgress(), four, day, seeded(day))!,
        gameCard(learning(four.slice(0, 2)), four.slice(2), day, seeded(day))!,
      ]) {
        expect(card.type).toBe('memory');
        checkGroup(card, MEMORY_PAIRS);
      }
    }
  });

  it('5 mots utilisables : relier les jours impairs, paires cachées les jours pairs', () => {
    const five = usable().slice(0, MATCH_UNLOCK);
    for (const day of [1, 2, 3, 4]) {
      const card = gameCard(emptyProgress(), five, day, seeded(day))!;
      expect(card.type).toBe(day % 2 === 1 ? 'match' : 'memory');
    }
  });

  it('beaucoup de mots appris : relier les jours impairs, paires cachées les jours pairs', () => {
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
    // Relier seul permis, mais seulement 4 mots utilisables : rien, jamais les paires cachées.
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

/** Les mots comparés sans casse ni ponctuation autour. */
const bareKey = (w: string): string => norm(w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));
const programIds = new Set(program.map((i) => i.id));

describe('comprendre à l’oreille', () => {
  it('pour chaque modèle : une phrase du modèle, et 3 français distincts dont le bon, tirés du même modèle', () => {
    for (const p of PATTERNS) {
      const picked = new Set<number>();
      for (const seed of SEEDS) {
        const card = hearCard(p, seeded(seed));
        expect(card.type).toBe('hear');
        const [pid, rank] = card.item.id.split('#');
        expect(pid).toBe(p.id);
        const i = Number(rank);
        picked.add(i);
        const s = sentence(p, p.fillers[i]);
        expect(card.sentence).toEqual(s);
        expect(card.item).toEqual({ id: `${p.id}#${i}`, en: s.en, fr: s.fr, say: '', kind: 'phrase' });
        expect(programIds.has(card.item.id)).toBe(false);
        expect(card.choices).toHaveLength(3);
        expect(new Set(card.choices.map(norm)).size).toBe(3);
        expect(card.choices).toContain(s.fr);
        const frOfPattern = p.fillers.map((f) => sentence(p, f).fr);
        for (const c of card.choices) expect(frOfPattern).toContain(c);
      }
      expect(picked.size, p.id).toBeGreaterThan(1);
    }
  });

  it('un modèle de moins de 3 morceaux est refusé', () => {
    const p: Pattern = { ...PATTERNS[0], fillers: PATTERNS[0].fillers.slice(0, 2) };
    expect(canHear(p)).toBe(false);
    expect(() => hearCard(p, seeded(1))).toThrow();
    for (const x of PATTERNS) expect(canHear(x), x.id).toBe(true);
  });

  it('hearCardAt donne la phrase du morceau demandé', () => {
    for (const p of PATTERNS) {
      p.fillers.forEach((f, i) => {
        const card = hearCardAt(p, i, seeded(i + 3));
        expect(card.item.id).toBe(`${p.id}#${i}`);
        expect(card.sentence).toEqual(sentence(p, f));
        expect(card.choices).toContain(sentence(p, f).fr);
      });
    }
  });
});

describe('fabriquer la phrase', () => {
  /** Vrai si les étiquettes permettent d'écrire `en` (sans casse ni ponctuation). */
  function formable(tiles: string[], en: string): boolean {
    const left = tiles.map(bareKey);
    return en.split(' ').every((w) => {
      const at = left.indexOf(bareKey(w));
      if (at < 0) return false;
      left.splice(at, 1);
      return true;
    });
  }

  /** Une étiquette qui a le droit de garder une majuscule : « I » (et I'm...) ou un nom propre. */
  const mayBeUpper = (tile: string): boolean =>
    tile === 'I' || tile.startsWith("I'") || Object.values(PROPER_NAMES).flat().includes(tile);

  it('toutes les étiquettes se présentent pareil : sans ponctuation, en minuscules sauf I et les noms propres', () => {
    for (const p of PATTERNS) {
      p.fillers.forEach((f, i) => {
        for (const seed of SEEDS) {
          const card = buildCardAt(p, i, seeded(seed));
          for (const tile of card.choices) {
            expect(tile, `${p.id} ${tile}`).not.toMatch(/[.,?!;:]/);
            expect(tile, `${p.id} ${tile}`).toBe(tile.trim());
            if (tile !== tile.toLowerCase()) expect(mayBeUpper(tile), `${p.id} ${tile}`).toBe(true);
          }
          // La phrase entière garde sa majuscule et sa ponctuation ; elle reste constructible avec les étiquettes.
          expect(card.sentence).toEqual(sentence(p, f));
          expect(formable(card.choices, card.sentence!.en)).toBe(true);
          expect(isBuildRight(card, buildTarget(card))).toBe(true);
        }
      });
    }
    expect(buildTile('Hello,')).toBe('hello');
    expect(buildTile('you?')).toBe('you');
    expect(buildTile('I')).toBe('I');
    expect(buildTile("I'm")).toBe("I'm");
    expect(buildTile('Monday.')).toBe('Monday');
    expect(buildTile('Paris,')).toBe('Paris');
    expect(buildTile("Don't")).toBe("don't");
  });

  it('canBuildAt dit si une phrase a ses 2 mots en trop ; buildCardAt refuse sinon', () => {
    for (const p of PATTERNS) p.fillers.forEach((_, i) => expect(canBuildAt(p, i), `${p.id}#${i}`).toBe(true));
    const lone: Pattern = { id: 'essai-p1', lessonId: 'aucune', en: '{x} here.', fr: '{x} ici.', fillers: [{ en: 'I am', fr: 'Je suis' }] };
    expect(canBuildAt(lone, 0)).toBe(false);
    expect(() => buildCardAt(lone, 0, seeded(1))).toThrow();
  });

  it('buildCardAt fabrique la phrase du morceau demandé, chaque morceau de chaque modèle', () => {
    for (const p of PATTERNS) {
      p.fillers.forEach((f, i) => {
        const card = buildCardAt(p, i, seeded(i + 1));
        expect(card.item.id).toBe(`${p.id}#${i}`);
        expect(card.sentence).toEqual(sentence(p, f));
        expect(card.choices).toHaveLength(buildTarget(card).length + 2);
      });
    }
  });

  it('pour chaque modèle : toutes les étiquettes attendues plus 2 en trop, venues du modèle ou de la leçon', () => {
    for (const p of PATTERNS) {
      const lesson = lessons.find((l) => l.id === p.lessonId)!;
      for (const seed of SEEDS) {
        const card = buildCard(p, seeded(seed));
        expect(card.type).toBe('build');
        const i = Number(card.item.id.split('#')[1]);
        expect(card.item.id).toBe(`${p.id}#${i}`);
        const s = sentence(p, p.fillers[i]);
        expect(card.sentence).toEqual(s);
        expect(card.item).toEqual({ id: `${p.id}#${i}`, en: s.en, fr: s.fr, say: '', kind: 'phrase' });
        const target = buildTarget(card);
        expect(target).toEqual(s.en.split(' ').map(buildTile));
        expect(card.choices).toHaveLength(target.length + 2);

        // Les étiquettes attendues sont toutes là : la phrase se fabrique toujours.
        const extras = [...card.choices];
        for (const w of target) {
          expect(extras.indexOf(w), `${p.id} ${w}`).toBeGreaterThanOrEqual(0);
          extras.splice(extras.indexOf(w), 1);
        }
        expect(extras).toHaveLength(2);
        expect(isBuildRight(card, target)).toBe(true);

        // Les 2 en trop : absentes de la phrase, différentes entre elles, d'un autre morceau ou un mot de la leçon.
        const inTarget = new Set(target.map(bareKey));
        const allowed = new Set([
          ...p.fillers.filter((_, j) => j !== i).flatMap((f) => f.en.split(' ').map(bareKey)),
          ...lesson.items.filter((it) => !it.en.trim().includes(' ')).map((it) => bareKey(it.en)),
        ]);
        expect(new Set(extras.map(bareKey)).size).toBe(2);
        for (const e of extras) {
          expect(inTarget.has(bareKey(e)), `${p.id} ${e}`).toBe(false);
          expect(allowed.has(bareKey(e)), `${p.id} ${e}`).toBe(true);
        }

        // Aucune autre phrase de même sens ne se fabrique avec les étiquettes proposées.
        for (const [j, f] of p.fillers.entries()) {
          if (j === i) continue;
          const other = sentence(p, f);
          if (norm(other.fr) === norm(s.fr)) expect(formable(card.choices, other.en), `${p.id} ${other.en}`).toBe(false);
          // Et la phrase d'un autre morceau n'est jamais acceptée.
          expect(isBuildRight(card, other.en.split(' '))).toBe(false);
        }
      }
    }
  });

  it('accepte sans casse ni ponctuation finale, refuse un autre ordre ou une étiquette en trop', () => {
    const p = PATTERNS.find((x) => x.en.split(' ').length >= 3)!;
    const card = buildCard(p, seeded(2));
    const target = buildTarget(card);
    expect(isBuildRight(card, target.map((w) => w.toUpperCase()))).toBe(true);
    const noFinal = [...target.slice(0, -1), target.at(-1)!.replace(/[^\p{L}\p{N}]+$/u, '')];
    expect(isBuildRight(card, noFinal)).toBe(true);
    expect(isBuildRight(card, [...target].reverse())).toBe(false);
    expect(isBuildRight(card, target.slice(0, -1))).toBe(false);
    const extra = card.choices.find((c) => !target.includes(c))!;
    expect(isBuildRight(card, [...target, extra])).toBe(false);
    expect(isBuildRight(card, [])).toBe(false);
  });
});

describe('répondre', () => {
  it('les tours permis : une réplique à dire juste après une réplique de l’autre personne', () => {
    let total = 0;
    for (const d of DIALOGUES) {
      const turns = replyTurns(d);
      total += turns.length;
      d.turns.forEach((t, k) => {
        const ok = t.who === 'you' && k > 0 && d.turns[k - 1].who === 'other';
        expect(turns.includes(k), `${d.id} ${k}`).toBe(ok);
      });
    }
    expect(total).toBeGreaterThan(0);
  });

  it('pour chaque tour permis de chaque scène : la réplique de l’autre, et les 3 répliques mélangées', () => {
    for (const d of DIALOGUES) {
      for (const turn of replyTurns(d)) {
        const t = d.turns[turn];
        const before = d.turns[turn - 1];
        const orders = new Set<string>();
        for (const seed of SEEDS) {
          const card = replyCard(d, turn, seeded(seed));
          expect(card.type).toBe('reply');
          expect(card.item).toEqual({ id: `${d.id}#${turn}`, en: t.en, fr: t.fr, say: '', kind: 'phrase' });
          expect(programIds.has(card.item.id)).toBe(false);
          expect(card.sentence).toEqual({ en: before.en, fr: before.fr });
          expect(card.dialogueId).toBe(d.id);
          expect(card.turn).toBe(turn);
          expect([...card.choices].sort()).toEqual([t.en, ...t.wrong!].sort());
          expect(new Set(card.choices.map(norm)).size).toBe(3);
          expect(replyRight(card)).toBe(t.en);
          orders.add(card.choices.join('|'));
        }
        expect(orders.size, `${d.id} ${turn}`).toBeGreaterThan(1);
      }
    }
  });

  it('un tour qui n’est pas permis est refusé', () => {
    const d = DIALOGUES[0];
    const otherTurn = d.turns.findIndex((t) => t.who === 'other');
    for (const turn of [otherTurn, -1, d.turns.length, 1.5]) expect(() => replyCard(d, turn, seeded(1))).toThrow();
  });
});

describe('écouter la scène', () => {
  it('pour chaque scène : son identifiant et son titre, sans choix', () => {
    for (const d of DIALOGUES) {
      const card = sceneCard(d);
      expect(card).toEqual({
        type: 'scene',
        item: { id: d.id, en: d.title, fr: d.title, say: '', kind: 'phrase' },
        choices: [],
        dialogueId: d.id,
      });
      expect(programIds.has(card.item.id)).toBe(false);
    }
  });
});

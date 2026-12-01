import { describe, expect, it } from 'vitest';
import {
  MAX_NEW,
  MAX_REVIEW,
  MAX_SPEAK,
  PLANNED_CARDS,
  currentLesson,
  dueItems,
  planDaily,
  planLesson,
  previewDaily,
  withoutListen,
  type Card,
  type CardType,
  type SessionPlan,
} from '../../src/core/session';
import { pickChoices } from '../../src/core/choices';
import { allLessons } from '../../src/content';
import type { Item, Lesson } from '../../src/content/types';
import { addDays, type Day } from '../../src/core/dates';
import { emptyProgress, type Progress } from '../../src/core/progress';
import type { ItemState } from '../../src/core/srs';
import { seeded } from '../helpers/rng';
import { PLAN_DAY, planStates, planText } from '../helpers/plan-states';
import { canSpell, gapAnswer, gapCard, spellCard, spellTarget, trueFalseCard } from '../../src/core/exercises';
import { plansBefore } from '../helpers/plans-avant';

const today: Day = '2026-12-01';
const lessons = allLessons();
const programItems: Item[] = lessons.flatMap((l) => l.items);

const count = (cards: Card[], type: CardType): number => cards.filter((c) => c.type === type).length;
const ids = (cards: Card[]): string[] => cards.map((c) => c.item.id);
/**
 * Les cartes de la séance sans le jeu du jour, qui s'ajoute après les limites ; vérifie au passage qu'il y a au plus
 * un jeu, en dernier.
 */
function withoutGame(cards: Card[]): Card[] {
  const games = cards.filter((c) => c.type === 'match' || c.type === 'memory');
  expect(games.length).toBeLessThanOrEqual(1);
  if (games.length === 1) expect(cards.at(-1)).toBe(games[0]);
  return cards.filter((c) => !games.includes(c));
}

function state(level: ItemState['level'], due: Day): ItemState {
  return { level, due, known: false };
}

/** Les leçons du début du programme, prises jusqu'à avoir au moins n éléments. */
function firstLessonsWith(n: number): Lesson[] {
  const out: Lesson[] = [];
  let total = 0;
  for (const l of lessons) {
    if (total >= n) break;
    out.push(l);
    total += l.items.length;
  }
  return out;
}

/** Tout le programme appris, leçons finies, à échéance dans le futur. */
function finishedProgress(): Progress {
  const p = emptyProgress();
  programItems.forEach((item, i) => {
    p.items[item.id] = state(2, addDays(today, 1 + (i % 9)));
  });
  p.lessonsDone = lessons.map((l) => l.id);
  return p;
}

describe('leçon en cours', () => {
  it('la première leçon sur une progression vide', () => {
    expect(currentLesson(emptyProgress())?.id).toBe(lessons[0].id);
  });

  it('la première leçon absente des leçons faites', () => {
    const p = emptyProgress();
    p.lessonsDone = [lessons[0].id];
    expect(currentLesson(p)?.id).toBe(lessons[1].id);
  });

  it('rien quand tout est fini', () => {
    expect(currentLesson(finishedProgress())).toBeNull();
  });

  it('saute une leçon non marquée faite dont tout est déjà vu', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items) p.items[item.id] = state(1, addDays(today, 2));
    expect(currentLesson(p)?.id).toBe(lessons[1].id);
  });

  it('rien quand tout est vu, même sans leçon marquée faite', () => {
    const p = finishedProgress();
    p.lessonsDone = [];
    expect(currentLesson(p)).toBeNull();
  });
});

describe('éléments à revoir', () => {
  it("échéance la plus ancienne d'abord, puis ordre du programme", () => {
    const p = emptyProgress();
    const [a, b, c, d] = programItems;
    p.items[d.id] = state(1, addDays(today, -3));
    p.items[c.id] = state(1, addDays(today, -1));
    p.items[b.id] = state(1, addDays(today, -3));
    p.items[a.id] = state(1, addDays(today, 2));
    expect(dueItems(p, today).map((i) => i.id)).toEqual([b.id, d.id, c.id]);
  });

  it("compte l'échéance du jour même et ignore un identifiant inconnu", () => {
    const p = emptyProgress();
    p.items[programItems[0].id] = state(1, today);
    p.items['inconnu'] = state(1, addDays(today, -5));
    expect(dueItems(p, today).map((i) => i.id)).toEqual([programItems[0].id]);
  });
});

describe('séance du jour', () => {
  it('progression vide : 4 découvertes, 4 reconnaître, 4 écouter, 2 parler, sur les 4 premiers éléments', () => {
    const plan = planDaily(emptyProgress(), today, seeded(1));
    const first4 = lessons[0].items.slice(0, 4).map((i) => i.id);
    expect(plan.kind).toBe('daily');
    expect(plan.scored).toBe(true);
    expect(plan.lessonId).toBe(lessons[0].id);
    expect(plan.cards.map((c) => c.type)).toEqual([
      ...Array(4).fill('discover'),
      ...Array(4).fill('recognize'),
      ...Array(4).fill('listen'),
      ...Array(2).fill('speak'),
    ]);
    expect(ids(plan.cards)).toEqual([...first4, ...first4, ...first4, ...first4.slice(0, 2)]);
  });

  it('sans le micro, aucune carte parler', () => {
    const p = emptyProgress();
    p.settings.speakCards = false;
    const plan = planDaily(p, today, seeded(1));
    expect(count(plan.cards, 'speak')).toBe(0);
    expect(plan.cards).toHaveLength(12);
  });

  it('les choix : 3 traductions pour reconnaître et écouter, aucun pour découvrir et parler', () => {
    const plan = planDaily(emptyProgress(), today, seeded(1));
    for (const card of plan.cards) {
      if (card.type === 'recognize' || card.type === 'listen') {
        expect(card.choices).toHaveLength(3);
        expect(card.choices).toContain(card.item.fr);
      } else {
        expect(card.choices).toEqual([]);
      }
    }
  });

  it('12 éléments à échéance : 8 révisions les plus anciennes, puis 4 nouveautés à 2 cartes', () => {
    const learned = firstLessonsWith(12);
    const p = emptyProgress();
    p.lessonsDone = learned.map((l) => l.id);
    const learnedItems = learned.flatMap((l) => l.items);
    learnedItems.forEach((item, i) => {
      // Les 12 premiers à échéance, de plus en plus récente ; les autres pas encore.
      p.items[item.id] = state(1, i < 12 ? addDays(today, -20 + i) : addDays(today, 3));
    });
    const next = currentLesson(p)!;
    expect(next.items.length).toBeGreaterThanOrEqual(MAX_NEW);

    const plan = planDaily(p, today, seeded(1));
    const reviews = plan.cards.slice(0, MAX_REVIEW);
    expect(ids(reviews)).toEqual(learnedItems.slice(0, 8).map((i) => i.id));
    // Niveau 1 : reconnaître, ou vrai ou faux (ouvert par défaut).
    expect(reviews.every((c) => c.type === 'recognize' || c.type === 'truefalse')).toBe(true);

    const rest = withoutGame(plan.cards).slice(MAX_REVIEW).filter((c) => c.type !== 'speak');
    const new4 = next.items.slice(0, 4).map((i) => i.id);
    expect(rest.map((c) => c.type)).toEqual([...Array(4).fill('discover'), ...Array(4).fill('recognize')]);
    expect(ids(rest)).toEqual([...new4, ...new4]);
    expect(withoutGame(plan.cards).filter((c) => c.type !== 'speak')).toHaveLength(PLANNED_CARDS);
    expect(count(plan.cards, 'speak')).toBe(MAX_SPEAK);
  });

  it("60 jours d'absence avec tout à échéance : toujours 8 révisions, les plus anciennes d'abord", () => {
    const start: Day = '2026-09-01';
    const p = emptyProgress();
    p.lessonsDone = lessons.map((l) => l.id);
    programItems.forEach((item, i) => {
      // Échéances mélangées, toutes passées de plus d'un mois au retour.
      p.items[item.id] = state(((i % 5) + 1) as ItemState['level'], addDays(start, (i * 7) % 23));
    });
    const back = addDays(start, 60);
    const due = dueItems(p, back);
    expect(due.length).toBe(programItems.length);
    expect(due.length).toBeGreaterThanOrEqual(30);

    const plan = planDaily(p, back, seeded(1));
    expect(plan.kind).toBe('daily');
    const cards = withoutGame(plan.cards);
    expect(cards).toHaveLength(MAX_REVIEW);
    expect(ids(cards)).toEqual(due.slice(0, MAX_REVIEW).map((i) => i.id));
    const dues = cards.map((c) => p.items[c.item.id].due);
    expect([...dues].sort()).toEqual(dues);
    const oldest = [...programItems.map((i) => p.items[i.id].due)].sort().slice(0, MAX_REVIEW);
    expect(dues).toEqual(oldest);
  });

  it('date reculée : aucune révision, pas d\'erreur', () => {
    const p = emptyProgress();
    const firstLesson = lessons[0];
    for (const item of firstLesson.items) p.items[item.id] = state(1, '2026-12-11');
    p.lessonsDone = [firstLesson.id];
    const plan = planDaily(p, today, seeded(1));
    expect(count(plan.cards, 'recognize')).toBe(MAX_NEW);
    expect(plan.cards.every((c) => !p.items[c.item.id])).toBe(true);
    expect(plan.lessonId).toBe(lessons[1].id);
  });

  it('leçon en cours à moitié vue : les nouveautés reprennent au premier élément non vu', () => {
    const lesson = lessons[0];
    const half = Math.floor(lesson.items.length / 2);
    const p = emptyProgress();
    for (const item of lesson.items.slice(0, half)) p.items[item.id] = state(1, addDays(today, 2));
    const plan = planDaily(p, today, seeded(1));
    const expected = lesson.items.slice(half, half + MAX_NEW).map((i) => i.id);
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(expected);
  });

  it('une seule nouveauté possible quand il ne reste rien à voir dans la leçon en cours', () => {
    const lesson = lessons[0];
    const p = emptyProgress();
    for (const item of lesson.items.slice(0, -1)) p.items[item.id] = state(1, addDays(today, 2));
    const plan = planDaily(p, today, seeded(1));
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual([lesson.items.at(-1)!.id]);
  });

  it('une carte de révision selon le niveau, et ranger les mots pour une phrase de niveau 3 ou plus', () => {
    const word = programItems.find((i) => i.kind === 'word')!;
    const phrase = programItems.find((i) => i.kind === 'phrase')!;
    const expectations: [Item, ItemState['level'], CardType][] = [
      [word, 1, 'recognize'],
      [word, 2, 'recognize'],
      [word, 3, 'listen'],
      [word, 4, 'translate'],
      [word, 5, 'translate'],
      [phrase, 1, 'recognize'],
      [phrase, 2, 'recognize'],
      [phrase, 3, 'order'],
      [phrase, 4, 'order'],
      [phrase, 5, 'order'],
    ];
    for (const [item, level, type] of expectations) {
      const p = emptyProgress();
      p.items[item.id] = state(level, today);
      // Sans les nouveaux exercices (liste vide) : les cartes d'avant ; le cas où ils sont ouverts est vérifié
      // plus bas (« la carte d'une révision selon le niveau, avec tous les exercices ouverts »).
      const card = planDaily(p, today, seeded(1), []).cards[0];
      expect(card.item.id).toBe(item.id);
      expect(card.type).toBe(type);
      if (type === 'translate') {
        expect(card.choices).toHaveLength(3);
        expect(card.choices).toContain(item.en);
      } else if (type === 'order') {
        expect(card.choices).toEqual([]);
      } else {
        expect(card.choices).toContain(item.fr);
      }
    }
  });

  it('programme fini, rien à échéance : séance de révision libre, non notée, 8 cartes', () => {
    const p = finishedProgress();
    const plan = planDaily(p, today, seeded(1));
    expect(plan.kind).toBe('review');
    expect(plan.scored).toBe(false);
    expect(plan.lessonId).toBeNull();
    const cards = withoutGame(plan.cards);
    expect(cards).toHaveLength(8);
    // Niveau 2 : reconnaître, ou vrai ou faux (ouvert par défaut).
    expect(cards.every((c) => c.type === 'recognize' || c.type === 'truefalse')).toBe(true);
    expect(plan.cards.every((c) => p.items[c.item.id] !== undefined)).toBe(true);
  });

  it('révision libre : 8 éléments tirés au hasard, jamais plus, sans doublon, autres à une autre graine', () => {
    const p = finishedProgress();
    const selections = [1, 2, 3, 4, 5].map((seed) => ids(withoutGame(planDaily(p, today, seeded(seed)).cards)));
    for (const s of selections) {
      expect(s.length).toBeLessThanOrEqual(MAX_REVIEW);
      expect(new Set(s).size).toBe(s.length);
    }
    const sorted = selections.map((s) => [...s].sort().join(','));
    expect(new Set(sorted).size).toBeGreaterThan(1);
  });

  it('révision libre avec moins de 8 éléments appris : tous, une seule fois', () => {
    const p = emptyProgress();
    const few = programItems.slice(0, 3);
    for (const item of few) p.items[item.id] = state(2, addDays(today, 3));
    p.lessonsDone = lessons.map((l) => l.id);
    const plan = planDaily(p, today, seeded(4));
    expect(plan.kind).toBe('review');
    expect([...ids(plan.cards)].sort()).toEqual(few.map((i) => i.id).sort());
  });

  it('progression réparée, toutes les leçons marquées faites mais rien d’appris : nouveautés de la première leçon', () => {
    const p = emptyProgress();
    p.lessonsDone = lessons.map((l) => l.id);
    const plan = planDaily(p, today, seeded(1));
    expect(plan.cards.length).toBeGreaterThan(0);
    expect(plan.kind).toBe('daily');
    expect(plan.scored).toBe(true);
    expect(plan.lessonId).toBe(lessons[0].id);
    const fresh = lessons[0].items.slice(0, MAX_NEW).map((i) => i.id);
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(fresh);
    expect(plan).toEqual(planDaily(emptyProgress(), today, seeded(1)));
  });

  it('programme fini mais des éléments à échéance : séance du jour avec révisions seules', () => {
    const p = finishedProgress();
    p.items[programItems[3].id] = state(4, today);
    const plan = planDaily(p, today, seeded(1));
    expect(plan.kind).toBe('daily');
    expect(plan.scored).toBe(true);
    expect(ids(withoutGame(plan.cards))).toEqual([programItems[3].id]);
  });

  it('leçon en cours toute vue mais pas marquée faite : nouveautés de la leçon suivante', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items) p.items[item.id] = state(1, addDays(today, 2));
    const plan = planDaily(p, today, seeded(1));
    expect(plan.cards.length).toBeGreaterThan(0);
    const fresh = lessons[1].items.slice(0, MAX_NEW).map((i) => i.id);
    expect(ids(plan.cards.filter((c) => c.type === 'discover'))).toEqual(fresh);
    expect(plan.lessonId).toBe(lessons[1].id);
  });

  it('jamais 0 carte tant qu\'il reste du contenu non vu', () => {
    for (let k = 0; k < lessons.length; k++) {
      const p = emptyProgress();
      for (const l of lessons.slice(0, k)) for (const item of l.items) p.items[item.id] = state(1, addDays(today, 2));
      const plan = planDaily(p, today, seeded(1));
      expect(plan.kind).toBe('daily');
      expect(plan.cards.length).toBeGreaterThan(0);
    }
  });

  it('même séance à graine égale', () => {
    const a = planDaily(emptyProgress(), today, seeded(9));
    const b = planDaily(emptyProgress(), today, seeded(9));
    expect(a).toEqual(b);
  });
});

describe('refaire ou faire une leçon', () => {
  it('la leçon en cours sur une progression vide : tous les éléments, notée', () => {
    const lesson = lessons[0];
    const plan = planLesson(emptyProgress(), lesson.id, seeded(1));
    const all = lesson.items.map((i) => i.id);
    expect(plan.kind).toBe('lesson');
    expect(plan.scored).toBe(true);
    expect(plan.lessonId).toBe(lesson.id);
    const n = lesson.items.length;
    expect(ids(plan.cards.slice(0, n))).toEqual(all);
    expect(plan.cards.slice(0, n).every((c) => c.type === 'discover')).toBe(true);
    expect(ids(plan.cards.slice(n, 2 * n))).toEqual(all);
    expect(plan.cards.slice(n, 2 * n).every((c) => c.type === 'recognize')).toBe(true);
    const third = plan.cards.slice(2 * n, 3 * n);
    expect(ids(third)).toEqual(all);
    for (const c of third) expect(c.type).toBe(c.item.kind === 'phrase' ? 'order' : 'listen');
    const speak = plan.cards.slice(3 * n);
    expect(speak.every((c) => c.type === 'speak')).toBe(true);
    expect(ids(speak)).toEqual(all.slice(0, MAX_SPEAK));
  });

  it('sans le micro, aucune carte parler', () => {
    const p = emptyProgress();
    p.settings.speakCards = false;
    const lesson = lessons[0];
    const plan = planLesson(p, lesson.id, seeded(1));
    expect(count(plan.cards, 'speak')).toBe(0);
    expect(plan.cards).toHaveLength(3 * lesson.items.length);
  });

  it('une leçon déjà faite : non notée', () => {
    const p = emptyProgress();
    for (const item of lessons[0].items) p.items[item.id] = state(3, addDays(today, 2));
    p.lessonsDone = [lessons[0].id];
    expect(planLesson(p, lessons[0].id, seeded(1)).scored).toBe(false);
  });

  it('une leçon plus loin que la leçon en cours : erreur', () => {
    expect(() => planLesson(emptyProgress(), lessons[2].id, seeded(1))).toThrow(Error);
  });

  it('une leçon inconnue : erreur', () => {
    expect(() => planLesson(emptyProgress(), 'inconnue', seeded(1))).toThrow(Error);
  });
});

describe('sans voix anglaise', () => {
  const key = (c: Card): string => `${c.type}:${c.item.id}`;

  it('séance du jour : plus aucune carte écouter, aucun doublon, le reste inchangé', () => {
    const p = emptyProgress();
    const level3 = programItems[0];
    p.items[level3.id] = state(3, today);
    p.lessonsDone = [];
    const plan = planDaily(p, today, seeded(1));
    expect(count(plan.cards, 'listen')).toBeGreaterThan(0);
    const out = withoutListen(plan, seeded(1));
    expect(count(out.cards, 'listen')).toBe(0);
    expect(new Set(out.cards.map(key)).size).toBe(out.cards.length);
    // Une révision écouter sans carte reconnaître du même élément devient une carte reconnaître.
    expect(out.cards.some((c) => c.type === 'recognize' && c.item.id === level3.id)).toBe(true);
    expect(out.cards.filter((c) => c.type !== 'recognize')).toEqual(plan.cards.filter((c) => c.type !== 'recognize' && c.type !== 'listen'));
    expect({ ...out, cards: [] }).toEqual({ ...plan, cards: [] });
  });

  it('une carte écouter dont l’élément a déjà une carte reconnaître est retirée', () => {
    const plan = planLesson(emptyProgress(), lessons[0].id, seeded(1));
    const out = withoutListen(plan, seeded(1));
    expect(count(out.cards, 'listen')).toBe(0);
    expect(count(out.cards, 'recognize')).toBe(count(plan.cards, 'recognize'));
    expect(out.cards).toHaveLength(plan.cards.length - count(plan.cards, 'listen'));
  });

  it('épeler devient traduire, ou disparaît si l’élément a déjà sa carte traduire ; vrai ou faux reste', () => {
    const [a, b] = programItems.filter(canSpell);
    const rng = seeded(4);
    const translateB: Card = { type: 'translate', item: b, choices: pickChoices(b, 'en', rng) };
    const tf = trueFalseCard(a, rng);
    const plan: SessionPlan = {
      kind: 'daily',
      scored: true,
      lessonId: null,
      cards: [spellCard(a, rng), translateB, tf, spellCard(b, rng)],
    };
    const out = withoutListen(plan, seeded(2));
    expect(count(out.cards, 'spell')).toBe(0);
    expect(new Set(out.cards.map(key)).size).toBe(out.cards.length);
    expect(out.cards.map(key)).toEqual([`translate:${a.id}`, `translate:${b.id}`, `truefalse:${a.id}`]);
    // La carte traduire venue d'épeler a ses 3 choix en anglais, la bonne réponse comprise.
    const fromSpell = out.cards[0];
    expect(fromSpell.choices).toHaveLength(3);
    expect(fromSpell.choices).toContain(a.en);
    expect(out.cards[1]).toBe(translateB);
    expect(out.cards[2]).toBe(tf);
  });

  it('sans carte écouter ni épeler, la séance ne change pas', () => {
    const plan = planDaily(emptyProgress(), today, seeded(1));
    const noListen = { ...plan, cards: plan.cards.filter((c) => c.type !== 'listen') };
    expect(withoutListen(noListen, seeded(1))).toEqual(noListen);
  });
});

describe('annonce de la séance du jour', () => {
  const half = Math.floor(lessons[1].items.length / 2);

  function states(): Record<string, Progress> {
    const due12 = emptyProgress();
    programItems.slice(0, 12).forEach((item) => (due12.items[item.id] = state(1, addDays(today, -1))));

    const halfSeen = emptyProgress();
    lessons[0].items.forEach((item) => (halfSeen.items[item.id] = state(2, addDays(today, 5))));
    halfSeen.lessonsDone = [lessons[0].id];
    lessons[1].items.slice(0, half).forEach((item) => (halfSeen.items[item.id] = state(2, addDays(today, 5))));

    const repaired = finishedProgress();
    programItems.forEach((item) => (repaired.items[item.id] = state(2, addDays(today, 3))));
    repaired.lessonsDone = lessons.map((l) => l.id);

    const unseenButDone = emptyProgress();
    unseenButDone.lessonsDone = lessons.map((l) => l.id);

    return {
      vide: emptyProgress(),
      'douze dus': due12,
      'leçon à moitié vue': halfSeen,
      'programme fini, rien de dû': finishedProgress(),
      'tout marqué fait, tout vu': repaired,
      'tout marqué fait, rien vu': unseenButDone,
    };
  }

  for (const [name, p] of Object.entries(states())) {
    it(`annonce ce que le plan compose : ${name}`, () => {
      const plan = planDaily(p, today, seeded(7));
      const preview = previewDaily(p, today);
      const newIds = new Set(plan.cards.filter((c) => c.type === 'discover').map((c) => c.item.id));
      const reviewIds = new Set(
        plan.cards.filter((c) => !['discover', 'speak'].includes(c.type) && p.items[c.item.id]).map((c) => c.item.id),
      );
      expect(preview.kind).toBe(plan.kind);
      expect(preview.fresh).toBe(newIds.size);
      expect(preview.review).toBe(reviewIds.size);
    });
  }

  it('leçon à moitié vue : rang, éléments vus et taille', () => {
    const preview = previewDaily(states()['leçon à moitié vue'], today);
    expect(preview.lesson?.id).toBe(lessons[1].id);
    expect(preview.lessonIndex).toBe(2);
    expect(preview.lessonCount).toBe(lessons.length);
    expect(preview.lessonSeen).toBe(half);
    expect(preview.lessonSize).toBe(lessons[1].items.length);
  });

  it('programme fini : pas de leçon, rang 0', () => {
    const preview = previewDaily(finishedProgress(), today);
    expect(preview.lesson).toBeNull();
    expect(preview.lessonIndex).toBe(0);
    expect(preview.lessonSeen).toBe(0);
    expect(preview.lessonSize).toBe(0);
  });
});

describe('nouveaux exercices dans la séance du jour', () => {
  const ALL: CardType[] = ['truefalse', 'gap', 'spell', 'match', 'memory'];
  const GAMES: CardType[] = ['match', 'memory'];
  const isGame = (c: Card): boolean => GAMES.includes(c.type);
  const key = (c: Card): string => `${c.type}:${c.item.id}`;

  it('liste vide : exactement la séance d’avant ces exercices, mêmes cartes, même ordre', () => {
    expect(Object.keys(plansBefore)).toHaveLength(18);
    for (const [name, p] of Object.entries(planStates())) {
      for (const seed of [1, 2, 3]) {
        expect(planText(planDaily(p, PLAN_DAY, seeded(seed), [])), `${name} ${seed}`).toEqual(
          plansBefore[`${name} ${seed}`],
        );
      }
    }
  });

  it('liste par défaut : tous les nouveaux exercices, jeux compris', () => {
    let games = 0;
    for (const [name, p] of Object.entries(planStates())) {
      for (const seed of [1, 2, 3]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed));
        expect(plan, `${name} ${seed}`).toEqual(planDaily(p, PLAN_DAY, seeded(seed), ALL));
        games += plan.cards.filter(isGame).length;
      }
    }
    // Le contrôle porte bien sur des séances avec un jeu.
    expect(games).toBeGreaterThan(0);
  });

  it('la carte d’une révision selon le niveau, avec tous les exercices ouverts', () => {
    const seen = new Set<string>();
    for (const item of programItems) {
      const gap = gapCard(item, seeded(1)) !== null;
      for (const level of [1, 2, 3, 4, 5] as const) {
        let allowed: CardType[];
        if (level <= 2) allowed = ['recognize', 'truefalse'];
        else if (item.kind === 'phrase') allowed = level === 3 && gap ? ['gap'] : ['order'];
        else if (level === 3) allowed = ['listen'];
        else allowed = canSpell(item) ? ['translate', 'spell'] : ['translate'];
        for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
          const p = emptyProgress();
          p.items[item.id] = state(level, today);
          const card = planDaily(p, today, seeded(seed), ALL).cards[0];
          expect(card.item.id).toBe(item.id);
          expect(allowed, `${item.id} niveau ${level}`).toContain(card.type);
          seen.add(`${item.kind} ${level} ${card.type}`);
          if (card.type === 'truefalse') expect(card.choices).toHaveLength(1);
          if (card.type === 'gap') {
            expect(card.choices).toHaveLength(3);
            expect(card.choices).toContain(gapAnswer(card));
          }
          if (card.type === 'spell') expect(card.choices).toHaveLength(spellTarget(item).length + 2);
        }
      }
    }
    // Les deux tirages possibles arrivent vraiment.
    for (const k of ['word 1 recognize', 'word 1 truefalse', 'phrase 2 truefalse', 'phrase 3 gap', 'phrase 3 order']) {
      expect(seen).toContain(k);
    }
    for (const k of ['word 4 translate', 'word 4 spell', 'word 5 spell', 'phrase 4 order']) expect(seen).toContain(k);
  });

  it('le jeu du jour en dernier, une seule fois, et la séance hors jeu garde ses éléments et ses limites', () => {
    for (const [name, p] of Object.entries(planStates())) {
      for (const seed of [1, 2, 3, 4]) {
        const plan = planDaily(p, PLAN_DAY, seeded(seed), ALL);
        const before = planDaily(p, PLAN_DAY, seeded(seed), []);
        const games = plan.cards.filter(isGame);
        expect(games.length, name).toBeLessThanOrEqual(1);
        if (games.length === 1) expect(plan.cards.at(-1)).toBe(games[0]);
        const rest = plan.cards.filter((c) => !isGame(c));
        expect(ids(rest), name).toEqual(ids(before.cards));
        expect(rest.map((c) => c.type === 'discover' || c.type === 'speak')).toEqual(
          before.cards.map((c) => c.type === 'discover' || c.type === 'speak'),
        );
        expect({ ...plan, cards: [] }).toEqual({ ...before, cards: [] });
        expect(count(rest, 'discover')).toBeLessThanOrEqual(MAX_NEW);
        expect(rest.filter((c) => c.type !== 'speak').length).toBeLessThanOrEqual(PLANNED_CARDS);
        expect(new Set(plan.cards.map(key)).size).toBe(plan.cards.length);
      }
    }
  });

  it('un jeu dès 8 éléments appris, en séance du jour comme en révision libre', () => {
    const states = planStates();
    for (const name of ['absence', 'mélange', 'fini']) {
      const plan = planDaily(states[name], PLAN_DAY, seeded(1), ALL);
      expect(isGame(plan.cards.at(-1)!), name).toBe(true);
    }
    expect(planDaily(emptyProgress(), today, seeded(1), ALL).cards.some(isGame)).toBe(false);
    const seven = emptyProgress();
    programItems.slice(0, 7).forEach((item) => (seven.items[item.id] = state(1, today)));
    expect(planDaily(seven, today, seeded(1), ALL).cards.some(isGame)).toBe(false);
  });

  it('les jeux alternent selon le rang du jour, le même toute la journée', () => {
    const p = planStates()['mélange'];
    const game = (visited: Day[]): CardType => {
      const q = { ...p, daysVisited: visited };
      return planDaily(q, PLAN_DAY, seeded(1), ALL).cards.at(-1)!.type;
    };
    expect(game([])).toBe('match');
    expect(game([PLAN_DAY])).toBe('match');
    expect(game(['2026-11-30'])).toBe('memory');
    expect(game(['2026-11-30', PLAN_DAY])).toBe('memory');
    expect(game(['2026-11-29', '2026-11-30'])).toBe('match');
  });

  it('les mots du jeu viennent d’abord de la séance', () => {
    const p = planStates()['mélange'];
    const plan = planDaily(p, PLAN_DAY, seeded(2), ALL);
    const game = plan.cards.at(-1)!;
    const inSession = new Set(plan.cards.filter((c) => !isGame(c)).map((c) => c.item.id));
    const sessionWords = programItems.filter((i) => inSession.has(i.id) && i.kind === 'word' && i.en.length <= 16);
    const fromSession = game.group!.filter((i) => inSession.has(i.id)).length;
    expect(fromSession).toBe(Math.min(game.group!.length, sessionWords.length));
  });

  it('seuls les exercices ouverts apparaissent', () => {
    for (const [name, p] of Object.entries(planStates())) {
      const plan = planDaily(p, PLAN_DAY, seeded(1), ['truefalse']);
      for (const c of plan.cards) expect(['gap', 'spell', 'match', 'memory'], name).not.toContain(c.type);
    }
  });

  it('un seul jeu ouvert : c’est lui, même le jour de l’autre', () => {
    const p = planStates()['mélange'];
    for (const visited of [[], ['2026-11-30']] as Day[][]) {
      const q = { ...p, daysVisited: visited };
      expect(planDaily(q, PLAN_DAY, seeded(1), ['match']).cards.at(-1)!.type).toBe('match');
      expect(planDaily(q, PLAN_DAY, seeded(1), ['memory']).cards.at(-1)!.type).toBe('memory');
      expect(planDaily(q, PLAN_DAY, seeded(1), ['truefalse', 'gap', 'spell']).cards.some(isGame)).toBe(false);
    }
  });

  it('une leçon entière n’a pas de jeu', () => {
    const p = planStates()['mélange'];
    const lesson = currentLesson(p)!;
    const plan = planLesson(p, lesson.id, seeded(1));
    expect(plan.cards.some(isGame)).toBe(false);
  });
});

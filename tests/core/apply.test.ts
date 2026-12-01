import { describe, expect, it } from 'vitest';
import { applySession } from '../../src/core/apply';
import { planDaily, planLesson, type CardResult, type SessionPlan } from '../../src/core/session';
import { allLessons } from '../../src/content';
import { addDays, type Day } from '../../src/core/dates';
import { daysCount, emptyProgress, learnedCount, type Progress } from '../../src/core/progress';
import { firstSeen, review, type ItemState } from '../../src/core/srs';
import { seeded } from '../helpers/rng';

const today: Day = '2026-12-01';
const lessons = allLessons();
const programItems = lessons.flatMap((l) => l.items);

function state(level: ItemState['level'], due: Day): ItemState {
  return { level, due, known: false };
}

/** Tous les résultats d'un plan, chacun réussi ou non selon `correct`. */
function allResults(plan: SessionPlan, correct: boolean): CardResult[] {
  return plan.cards.map((c) => ({ itemId: c.item.id, type: c.type, correct }));
}

/** Une progression avec un seul élément à revoir aujourd'hui. */
function oneDue(level: ItemState['level']): Progress {
  const p = emptyProgress();
  p.items[programItems[0].id] = state(level, today);
  return p;
}

describe('report des résultats', () => {
  it('une nouveauté vue reçoit le niveau 1', () => {
    const base = emptyProgress();
    const plan = planDaily(base, today, seeded(1));
    const out = applySession(base, plan, allResults(plan, true), today, true);
    const seen = new Set(plan.cards.map((c) => c.item.id));
    expect(Object.keys(out.items).sort()).toEqual([...seen].sort());
    for (const id of seen) expect(out.items[id]).toEqual(firstSeen(today));
  });

  it('une nouveauté sans carte découvrir ne compte pas', () => {
    const base = emptyProgress();
    const plan = planDaily(base, today, seeded(1));
    const id = plan.cards[0].item.id;
    const out = applySession(base, plan, [{ itemId: id, type: 'recognize', correct: true }], today, false);
    expect(out.items).toEqual({});
  });

  it('une révision réussie monte d\'un niveau', () => {
    const base = oneDue(2);
    const plan = planDaily(base, today, seeded(1));
    const out = applySession(base, plan, [{ itemId: programItems[0].id, type: 'recognize', correct: true }], today, true);
    expect(out.items[programItems[0].id]).toEqual(review(state(2, today), true, today));
    expect(out.items[programItems[0].id].level).toBe(3);
  });

  it('une seule erreur sur un élément le ramène au niveau 1', () => {
    const base = oneDue(4);
    const plan = planDaily(base, today, seeded(1));
    const id = programItems[0].id;
    const results: CardResult[] = [
      { itemId: id, type: 'translate', correct: true },
      { itemId: id, type: 'translate', correct: false },
    ];
    expect(applySession(base, plan, results, today, true).items[id]).toEqual(firstSeen(today));
  });

  it('une carte parler ratée ne change rien', () => {
    const base = oneDue(3);
    const plan = planDaily(base, today, seeded(1));
    const id = programItems[0].id;
    const out = applySession(base, plan, [{ itemId: id, type: 'speak', correct: false }], today, true);
    expect(out.items[id]).toEqual(base.items[id]);
    const both = applySession(
      base,
      plan,
      [
        { itemId: id, type: 'speak', correct: false },
        { itemId: id, type: 'listen', correct: true },
      ],
      today,
      true,
    );
    expect(both.items[id].level).toBe(4);
  });

  it('un jeu, raté ou réussi, ne change aucun niveau, seul ou avec une autre carte', () => {
    for (const type of ['match', 'memory'] as const) {
      const base = oneDue(3);
      const plan = planDaily(base, today, seeded(1));
      const id = programItems[0].id;
      // Appris, à revoir aujourd'hui, niveau 3 : compté, un échec le ramènerait à 1, une réussite le monterait à 4.
      expect(base.items[id]).toEqual(state(3, today));
      for (const correct of [false, true]) {
        const out = applySession(base, plan, [{ itemId: id, type, correct }], today, true);
        expect(out.items[id]).toEqual(state(3, today));
      }
      const both = applySession(
        base,
        plan,
        [
          { itemId: id, type, correct: false },
          { itemId: id, type: 'listen', correct: true },
        ],
        today,
        true,
      );
      expect(both.items[id].level).toBe(4);
    }
  });

  it('un jeu sur un élément pas encore vu ne le fait pas apprendre', () => {
    const base = emptyProgress();
    const plan = planDaily(base, today, seeded(1));
    const id = plan.cards[0].item.id;
    const out = applySession(base, plan, [{ itemId: id, type: 'match', correct: true }], today, true);
    expect(out.items).toEqual({});
  });

  it('vrai ou faux, mot manquant et épeler comptent comme les autres cartes', () => {
    for (const type of ['truefalse', 'gap', 'spell'] as const) {
      const id = programItems[0].id;
      const up = oneDue(2);
      const planUp = planDaily(up, today, seeded(1));
      expect(applySession(up, planUp, [{ itemId: id, type, correct: true }], today, true).items[id].level).toBe(3);
      const down = oneDue(4);
      const planDown = planDaily(down, today, seeded(1));
      expect(applySession(down, planDown, [{ itemId: id, type, correct: false }], today, true).items[id]).toEqual(
        firstSeen(today),
      );
    }
  });

  it('garde tels quels les écrans de présentation vus et les conversations faites', () => {
    const base = oneDue(2);
    base.seenIntros = ['truefalse', 'gap'];
    base.dialoguesDone = ['t1-d1'];
    const plan = planDaily(base, today, seeded(1));
    const out = applySession(base, plan, allResults(plan, true), today, true);
    expect(out.seenIntros).toEqual(['truefalse', 'gap']);
    expect(out.dialoguesDone).toEqual(['t1-d1']);
    expect(out.seenIntros).not.toBe(base.seenIntros);
    expect(out.dialoguesDone).not.toBe(base.dialoguesDone);
  });

  it('une carte découvrir ne compte pas dans la note d\'un élément déjà vu', () => {
    const base = oneDue(3);
    const plan = planDaily(base, today, seeded(1));
    const id = programItems[0].id;
    const out = applySession(base, plan, [{ itemId: id, type: 'discover', correct: false }], today, true);
    expect(out.items[id]).toEqual(base.items[id]);
  });

  it('une séance non notée ne modifie aucun élément présent', () => {
    const base = emptyProgress();
    programItems.forEach((item, i) => {
      base.items[item.id] = state(3, addDays(today, 1 + (i % 4)));
    });
    base.lessonsDone = lessons.map((l) => l.id);
    const plan = planDaily(base, today, seeded(1));
    expect(plan.scored).toBe(false);
    const out = applySession(base, plan, allResults(plan, false), today, true);
    expect(out.items).toEqual(base.items);

    const replay = planLesson(base, lessons[0].id, seeded(1));
    const out2 = applySession(base, replay, allResults(replay, false), today, true);
    expect(out2.items).toEqual(base.items);
  });

  it('une séance appliquée en partie puis en entier ne compte rien deux fois', () => {
    const base = oneDue(2);
    const plan = planDaily(base, today, seeded(1));
    const r = allResults(plan, true);
    // « Le second appel seul », calculé sur une copie prise avant tout appel.
    const pristine = structuredClone(base);
    const alone = applySession(pristine, plan, r, today, true);
    const partial = applySession(base, plan, r.slice(0, 5), today, false);
    const after = applySession(base, plan, r, today, true);
    expect(partial).not.toEqual(after);
    expect(after).toEqual(alone);
    expect(after.items[programItems[0].id].level).toBe(3);
    expect(after.daysVisited).toEqual([today]);
  });

  it('ne modifie pas la progression de départ', () => {
    const base = oneDue(2);
    base.daysVisited = ['2026-11-30'];
    const snapshot = JSON.parse(JSON.stringify(base)) as Progress;
    const plan = planDaily(base, today, seeded(1));
    const out = applySession(base, plan, allResults(plan, false), today, true);
    expect(base).toEqual(snapshot);
    expect(out).not.toBe(base);
  });

  it('le nombre de mots appris et de jours ne diminue jamais', () => {
    const bases: Progress[] = [emptyProgress(), oneDue(5)];
    const busy = emptyProgress();
    programItems.slice(0, 20).forEach((item, i) => {
      busy.items[item.id] = state(((i % 5) + 1) as ItemState['level'], addDays(today, -(i % 3)));
    });
    busy.lessonsDone = lessons.filter((l) => l.items.every((i) => busy.items[i.id])).map((l) => l.id);
    busy.daysVisited = ['2026-11-28', today];
    bases.push(busy);
    for (const base of bases) {
      for (const correct of [true, false]) {
        const plan = planDaily(base, today, seeded(4));
        const out = applySession(base, plan, allResults(plan, correct), today, true);
        expect(learnedCount(out)).toBeGreaterThanOrEqual(learnedCount(base));
        expect(daysCount(out)).toBeGreaterThanOrEqual(daysCount(base));
      }
    }
  });

  it('ajoute une leçon dont tous les éléments sont appris', () => {
    const base = emptyProgress();
    const lesson = lessons[0];
    const plan = planLesson(base, lesson.id, seeded(1));
    const partial = applySession(base, plan, allResults(plan, true).slice(0, 2), today, false);
    expect(partial.lessonsDone).toEqual([]);
    const out = applySession(base, plan, allResults(plan, true), today, true);
    expect(out.lessonsDone).toEqual([lesson.id]);
    for (const item of lesson.items) expect(out.items[item.id]).toEqual(firstSeen(today));
  });

  it('ajoute le jour une seule fois, et seulement s\'il y a un résultat', () => {
    const base = oneDue(2);
    const plan = planDaily(base, today, seeded(1));
    expect(applySession(base, plan, [], today, false).daysVisited).toEqual([]);
    const once = applySession(base, plan, allResults(plan, true), today, false);
    expect(once.daysVisited).toEqual([today]);
    const again = applySession(once, plan, allResults(plan, true), today, false);
    expect(again.daysVisited).toEqual([today]);
  });

  it('séance du jour finie : date retenue ; pas finie : inchangée', () => {
    const base = oneDue(2);
    base.lastDailyDone = '2026-11-20';
    const plan = planDaily(base, today, seeded(1));
    const r = allResults(plan, true);
    expect(applySession(base, plan, r, today, false).lastDailyDone).toBe('2026-11-20');
    expect(applySession(base, plan, r, today, true).lastDailyDone).toBe(today);
  });

  it('une leçon finie ne compte pas comme séance du jour', () => {
    const base = emptyProgress();
    const plan = planLesson(base, lessons[0].id, seeded(1));
    expect(applySession(base, plan, allResults(plan, true), today, true).lastDailyDone).toBeNull();
  });

  it('une séance de révision libre finie compte comme séance du jour ; pas finie, non', () => {
    const base = emptyProgress();
    programItems.forEach((item) => {
      base.items[item.id] = state(3, addDays(today, 2));
    });
    base.lessonsDone = lessons.map((l) => l.id);
    const plan = planDaily(base, today, seeded(1));
    expect(plan.kind).toBe('review');
    const r = allResults(plan, true);
    expect(applySession(base, plan, r, today, true).lastDailyDone).toBe(today);
    expect(applySession(base, plan, r, today, false).lastDailyDone).toBeNull();
  });
});

describe('faire la leçon en cours avec des éléments déjà vus', () => {
  /** Leçon en cours à moitié vue : la première moitié déjà vue, pas encore à revoir. */
  function halfSeen(): { base: Progress; seen: string[] } {
    const lesson = lessons[0];
    const base = emptyProgress();
    const seen = lesson.items.slice(0, Math.max(1, Math.floor(lesson.items.length / 2))).map((i) => i.id);
    // Vus ou révisés plus tôt dans la journée, ou avant : échéance demain ou après.
    seen.forEach((id, i) => {
      base.items[id] = i === 0 ? firstSeen(today) : state(2, addDays(today, i));
    });
    return { base, seen };
  }

  it('tout réussi : les éléments pas encore à revoir restent strictement inchangés', () => {
    const { base, seen } = halfSeen();
    const plan = planLesson(base, lessons[0].id, seeded(1));
    expect(plan.scored).toBe(true);
    const out = applySession(base, plan, allResults(plan, true), today, true);
    for (const id of seen) expect(out.items[id]).toEqual(base.items[id]);
    for (const item of lessons[0].items) {
      if (!seen.includes(item.id)) expect(out.items[item.id]).toEqual(firstSeen(today));
    }
  });

  it('une erreur sur un élément pas encore à revoir : il retombe au niveau 1', () => {
    const { base, seen } = halfSeen();
    base.items[seen[0]] = state(3, addDays(today, 3));
    const plan = planLesson(base, lessons[0].id, seeded(1));
    const results = allResults(plan, true).map((r) =>
      r.itemId === seen[0] && r.type === 'recognize' ? { ...r, correct: false } : r,
    );
    const out = applySession(base, plan, results, today, true);
    expect(out.items[seen[0]]).toEqual(firstSeen(today));
  });

  it('un élément à revoir aujourd\'hui et réussi monte toujours', () => {
    const { base, seen } = halfSeen();
    base.items[seen[0]] = state(2, today);
    const plan = planLesson(base, lessons[0].id, seeded(1));
    const out = applySession(base, plan, allResults(plan, true), today, true);
    expect(out.items[seen[0]]).toEqual(review(state(2, today), true, today));
  });

  it("un résultat dont l'élément n'est pas dans le plan est ignoré", () => {
    const base = emptyProgress();
    const plan = planDaily(base, today, seeded(1));
    const inPlan = new Set(plan.cards.map((c) => c.item.id));
    const foreign = programItems.find((i) => !inPlan.has(i.id))!;
    const results: CardResult[] = [...allResults(plan, true), { itemId: foreign.id, type: 'discover', correct: true }];
    const out = applySession(base, plan, results, today, true);
    expect(out.items[foreign.id]).toBeUndefined();
    expect(Object.keys(out.items).sort()).toEqual([...inPlan].sort());
  });
});

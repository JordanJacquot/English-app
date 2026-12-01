import { describe, expect, it } from 'vitest';
import { applySession } from '../../src/core/apply';
import { planDaily, planLesson, type CardResult, type SessionPlan } from '../../src/core/session';
import { allLessons } from '../../src/content';
import { addDays, type Day } from '../../src/core/dates';
import { daysCount, emptyProgress, learnedCount, repair, type Progress } from '../../src/core/progress';
import { firstSeen, review, type ItemState } from '../../src/core/srs';
import { seeded } from '../helpers/rng';
import { buildCard, hearCard, replyCard, replyTurns, sceneCard } from '../../src/core/exercises';
import { PATTERNS } from '../../src/content/patterns';
import { DIALOGUES } from '../../src/content/dialogues';
import type { Card, CardType } from '../../src/core/session';

const today: Day = '2026-12-01';
const lessons = allLessons();
const programItems = lessons.flatMap((l) => l.items);

function state(level: ItemState['level'], due: Day): ItemState {
  return { level, due, known: false, misses: 0, last: null };
}

/** Le niveau, l'échéance et « connu » seuls : ce que fixe la révision à cinq niveaux. */
const core = (s: ItemState | undefined) => (s === undefined ? undefined : { level: s.level, due: s.due, known: s.known });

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
    // La carte scène porte un élément fabriqué : jamais d'entrée pour lui.
    const seen = new Set(plan.cards.filter((c) => c.type !== 'scene').map((c) => c.item.id));
    expect(plan.cards.some((c) => c.type === 'scene')).toBe(true);
    expect(Object.keys(out.items).sort()).toEqual([...seen].sort());
    for (const id of seen) expect(core(out.items[id])).toEqual(core(firstSeen(today)));
    for (const id of seen) expect(out.items[id].misses).toBe(0);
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
    expect(out.items[programItems[0].id]).toEqual({ ...review(state(2, today), true, today), last: 'recognize' });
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
    expect(applySession(base, plan, results, today, true).items[id]).toEqual({
      ...firstSeen(today),
      misses: 1,
      last: 'translate',
    });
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
      expect(applySession(down, planDown, [{ itemId: id, type, correct: false }], today, true).items[id]).toEqual({
        ...firstSeen(today),
        misses: 1,
        last: type,
      });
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
    const unchanged = (items: Record<string, ItemState>) =>
      Object.fromEntries(Object.entries(items).map(([id, s]) => [id, { ...core(s), misses: s.misses }]));
    expect(unchanged(out.items)).toEqual(unchanged(base.items));

    const replay = planLesson(base, lessons[0].id, seeded(1));
    const out2 = applySession(base, replay, allResults(replay, false), today, true);
    expect(unchanged(out2.items)).toEqual(unchanged(base.items));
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
    for (const item of lesson.items) expect(core(out.items[item.id])).toEqual(core(firstSeen(today)));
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
    for (const id of seen) expect(core(out.items[id])).toEqual(core(base.items[id]));
    for (const item of lessons[0].items) {
      if (!seen.includes(item.id)) expect(core(out.items[item.id])).toEqual(core(firstSeen(today)));
    }
  });

  it('une erreur sur un élément pas encore à revoir : il retombe au niveau 1', () => {
    const { base, seen } = halfSeen();
    base.items[seen[0]] = state(3, addDays(today, 3));
    const plan = planLesson(base, lessons[0].id, seeded(1));
    const missed = plan.cards.find((c) => c.item.id === seen[0] && !['discover', 'speak', 'match', 'memory'].includes(c.type))!;
    const results = allResults(plan, true).map((r) =>
      r.itemId === seen[0] && r.type === missed.type ? { ...r, correct: false } : r,
    );
    const out = applySession(base, plan, results, today, true);
    expect(core(out.items[seen[0]])).toEqual(core(firstSeen(today)));
  });

  it('un élément à revoir aujourd\'hui et réussi monte toujours', () => {
    const { base, seen } = halfSeen();
    base.items[seen[0]] = state(2, today);
    const plan = planLesson(base, lessons[0].id, seeded(1));
    const out = applySession(base, plan, allResults(plan, true), today, true);
    expect(core(out.items[seen[0]])).toEqual(core(review(state(2, today), true, today)));
  });

  it("un résultat dont l'élément n'est pas dans le plan est ignoré", () => {
    const base = emptyProgress();
    const plan = planDaily(base, today, seeded(1));
    const inPlan = new Set(plan.cards.filter((c) => c.type !== 'scene').map((c) => c.item.id));
    const foreign = programItems.find((i) => !inPlan.has(i.id))!;
    const results: CardResult[] = [...allResults(plan, true), { itemId: foreign.id, type: 'discover', correct: true }];
    const out = applySession(base, plan, results, today, true);
    expect(out.items[foreign.id]).toBeUndefined();
    expect(Object.keys(out.items).sort()).toEqual([...inPlan].sort());
  });
});

describe('ce qui résiste, le dernier exercice, les compétences et les scènes', () => {
  const id = programItems[0].id;
  const item = programItems[0];
  const card = (type: CardType): Card => ({ type, item, choices: [] });
  /** Un plan fait à la main, noté ou non. */
  const handPlan = (cards: Card[], scored = true): SessionPlan => ({ kind: 'daily', scored, lessonId: null, cards });
  const r = (itemId: string, type: CardType, correct: boolean): CardResult => ({ itemId, type, correct });
  const withMisses = (misses: number): Progress => {
    const p = oneDue(3);
    p.items[id] = { ...p.items[id], misses };
    return p;
  };
  const scene = sceneCard(DIALOGUES[0]);
  const dialogue = DIALOGUES.find((d) => replyTurns(d).length > 0)!;
  const synthetic: Card[] = [
    scene,
    hearCard(PATTERNS[0], seeded(1)),
    buildCard(PATTERNS[1], seeded(1)),
    replyCard(dialogue, replyTurns(dialogue)[0], seeded(1)),
  ];

  it('une erreur ajoute 1, une réussite retire 1, jamais sous 0 ; le dernier exercice noté est retenu', () => {
    const plan = handPlan([card('recognize'), card('gap'), card('translate')]);
    const a = applySession(withMisses(1), plan, [r(id, 'recognize', false), r(id, 'gap', false)], today, true);
    expect(a.items[id].misses).toBe(3);
    expect(a.items[id].last).toBe('gap');
    const b = applySession(withMisses(1), plan, [r(id, 'gap', true), r(id, 'translate', true)], today, true);
    expect(b.items[id].misses).toBe(0);
    expect(b.items[id].last).toBe('translate');
    const c = applySession(withMisses(2), plan, [r(id, 'recognize', true), r(id, 'gap', false)], today, true);
    expect(c.items[id].misses).toBe(2);
  });

  it('découvrir, parler, les jeux et les cartes fabriquées ne changent ni les erreurs ni le dernier exercice', () => {
    for (const type of ['discover', 'speak', 'match', 'memory'] as const) {
      const base = withMisses(2);
      base.items[id] = { ...base.items[id], last: 'gap' };
      const out = applySession(base, handPlan([card(type)]), [r(id, type, false)], today, true);
      expect(out.items[id]).toEqual(base.items[id]);
    }
  });

  it('une séance non notée retient le dernier exercice mais ne change pas les erreurs', () => {
    const plan = handPlan([card('recognize'), card('gap')], false);
    const out = applySession(withMisses(1), plan, [r(id, 'recognize', false), r(id, 'gap', false)], today, true);
    expect(out.items[id].misses).toBe(1);
    expect(out.items[id].last).toBe('gap');
    expect(out.items[id].level).toBe(3);
  });

  it('une nouveauté ratée dès sa première séance compte une erreur', () => {
    const plan = handPlan([card('discover'), card('recognize')]);
    const out = applySession(emptyProgress(), plan, [r(id, 'discover', true), r(id, 'recognize', false)], today, true);
    expect(out.items[id]).toEqual({ ...firstSeen(today), misses: 1, last: 'recognize' });
  });

  it('chaque résultat d’une carte qui nourrit une compétence s’ajoute à son historique', () => {
    const base = oneDue(3);
    base.skills = { ecoute: '1', lecture: '', ecriture: '0', parole: '' };
    const [, hear, build, reply] = synthetic;
    const plan = handPlan([card('recognize'), card('listen'), card('speak'), card('discover'), card('match'), ...synthetic]);
    const results = [
      r(id, 'recognize', true),
      r(id, 'listen', false),
      r(id, 'speak', false),
      r(id, 'discover', true),
      r(id, 'match', true),
      r(scene.item.id, 'scene', true),
      r(hear.item.id, 'hear', true),
      r(build.item.id, 'build', false),
      r(reply.item.id, 'reply', true),
    ];
    const out = applySession(base, plan, results, today, true);
    expect(out.skills).toEqual({ ecoute: '1011', lecture: '1', ecriture: '00', parole: '0' });
    expect(base.skills).toEqual({ ecoute: '1', lecture: '', ecriture: '0', parole: '' });
    // Une séance non notée nourrit aussi les compétences.
    expect(applySession(base, { ...plan, scored: false }, results, today, true).skills).toEqual(out.skills);
  });

  it('le meilleur niveau de chaque compétence : le plus haut entre l’ancien et le niveau atteint, calculé depuis la base', () => {
    const base = oneDue(3);
    // Lecture : 4 réussites sur 4 (niveau 5) ; écoute : déjà au mieux 4, retombée à 2 ; écriture : jamais mieux que 1.
    base.skills = { ecoute: '1100', lecture: '111', ecriture: '000', parole: '' };
    base.bestSkills = { ecoute: 4, lecture: 2, ecriture: 0, parole: 3 };
    const plan = handPlan([card('recognize'), card('listen'), card('translate')]);
    const results = [r(id, 'recognize', true), r(id, 'listen', false), r(id, 'translate', false)];
    const out = applySession(base, plan, results, today, true);
    expect(out.skills).toEqual({ ecoute: '11000', lecture: '1111', ecriture: '0000', parole: '' });
    expect(out.bestSkills).toEqual({ ecoute: 4, lecture: 5, ecriture: 1, parole: 3 });
    expect(base.bestSkills).toEqual({ ecoute: 4, lecture: 2, ecriture: 0, parole: 3 });
    // Appliquée en partie puis en entier : le même résultat (toujours depuis la base).
    applySession(base, plan, results.slice(0, 1), today, false);
    expect(applySession(base, plan, results, today, true).bestSkills).toEqual(out.bestSkills);
  });

  it('l’historique garde les 40 derniers essais', () => {
    const base = oneDue(3);
    base.skills = { ...base.skills, lecture: '0'.repeat(40) };
    const out = applySession(base, handPlan([card('recognize')]), [r(id, 'recognize', true)], today, true);
    expect(out.skills.lecture).toBe('0'.repeat(39) + '1');
  });

  it('une scène écoutée est retenue une seule fois', () => {
    const base = emptyProgress();
    const plan = handPlan([scene]);
    const once = applySession(base, plan, [r(scene.item.id, 'scene', true)], today, false);
    expect(once.scenesHeard).toEqual([scene.item.id]);
    expect(applySession(once, plan, [r(scene.item.id, 'scene', true)], today, false).scenesHeard).toEqual([
      scene.item.id,
    ]);
    expect(base.scenesHeard).toEqual([]);
  });

  it('une leçon faite compte sa scène comme écoutée, comme à la relecture d’une sauvegarde', () => {
    const base = emptyProgress();
    const plan = planLesson(base, lessons[0].id, seeded(1));
    const out = applySession(base, plan, allResults(plan, true), today, true);
    expect(out.lessonsDone).toEqual([lessons[0].id]);
    expect(out.scenesHeard).toEqual([DIALOGUES.find((d) => d.afterLesson === lessons[0].id)!.id]);
    expect(repair(JSON.parse(JSON.stringify(out)))).toEqual(out);
  });

  it('les cartes fabriquées ne donnent jamais de niveau, même avec un résultat découvrir', () => {
    const plan = handPlan(synthetic);
    const results = synthetic.flatMap((c) => [r(c.item.id, c.type, false), r(c.item.id, 'discover', true)]);
    const out = applySession(emptyProgress(), plan, results, today, true);
    expect(out.items).toEqual({});
    expect(out.lessonsDone).toEqual([]);
  });

  it('appliquée en partie puis en entier, ou deux fois, la séance ne compte rien deux fois', () => {
    const base = withMisses(1);
    const plan = handPlan([card('recognize'), card('gap'), ...synthetic]);
    const results = [
      r(id, 'recognize', false),
      r(id, 'gap', false),
      ...synthetic.map((c) => r(c.item.id, c.type, true)),
    ];
    const alone = applySession(structuredClone(base), plan, results, today, true);
    applySession(base, plan, results.slice(0, 3), today, false);
    const after = applySession(base, plan, results, today, true);
    expect(after).toEqual(alone);
    expect(applySession(base, plan, results, today, true)).toEqual(alone);
    expect(after.items[id].misses).toBe(3);
    expect(after.skills).toEqual({ ecoute: '11', lecture: '00', ecriture: '1', parole: '' });
    expect(after.scenesHeard).toEqual([scene.item.id]);
  });
});

describe('les dernières phrases jouées et les séances en plus', () => {
  const first = allLessons()[0].items[0];
  const pattern = PATTERNS[0];
  const dialogue = DIALOGUES[0];
  const hear = hearCard(pattern, seeded(1));
  const build = buildCard(pattern, seeded(2));
  const reply = replyCard(dialogue, replyTurns(dialogue)[0], seeded(3));
  const plan = (kind: SessionPlan['kind'], cards: Card[]): SessionPlan => ({ kind, scored: true, lessonId: null, cards });
  const res = (c: Card, correct = true): CardResult => ({ itemId: c.item.id, type: c.type, correct });

  it('comprendre, fabriquer et répondre jouées vont à la fin de recent, sans doublon, réussies ou non', () => {
    const base = { ...emptyProgress(), recent: [reply.item.id, 'ancien'] };
    const other: Card = { type: 'recognize', item: first, choices: [] };
    const out = applySession(base, plan('daily', [hear, build, reply, other]), [res(hear, false), res(build), res(reply), res(other)], today, true);
    expect(out.recent).toEqual(['ancien', hear.item.id, build.item.id, reply.item.id].filter((x, i, a) => a.indexOf(x) === i));
    expect(base.recent).toEqual([reply.item.id, 'ancien']);
  });

  it('au plus 12, les plus récentes gardées ; calculé depuis la base, sans rien compter deux fois', () => {
    const base = { ...emptyProgress(), recent: Array.from({ length: 12 }, (_, i) => `x#${i}`) };
    const results = [res(hear), res(build), res(reply)];
    const p = plan('daily', [hear, build, reply]);
    const out = applySession(base, p, results, today, true);
    expect(out.recent).toHaveLength(12);
    expect(out.recent.slice(-3)).toEqual([hear.item.id, build.item.id, reply.item.id]);
    expect(applySession(base, p, results, today, true)).toEqual(out);
    applySession(base, p, results.slice(0, 1), today, false);
    expect(applySession(base, p, results, today, true)).toEqual(out);
    expect(repair(JSON.parse(JSON.stringify(out)))).toEqual(out);
  });

  it('une séance en plus finie ne compte pas comme séance du jour ; la révision libre et le jour, oui', () => {
    const base = { ...emptyProgress(), lastDailyDone: '2026-11-20' };
    const cards: Card[] = [{ type: 'recognize', item: first, choices: [] }];
    for (const [kind, expected] of [
      ['extra', '2026-11-20'],
      ['lesson', '2026-11-20'],
      ['daily', today],
      ['review', today],
    ] as const) {
      expect(applySession(base, plan(kind, cards), [res(cards[0])], today, true).lastDailyDone, kind).toBe(expected);
    }
  });
});
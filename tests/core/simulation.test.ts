import { describe, expect, it } from 'vitest';
import { allLessons } from '../../src/content';
import { PATTERNS } from '../../src/content/patterns';
import { applySession } from '../../src/core/apply';
import { addDays, type Day } from '../../src/core/dates';
import { emptyProgress, type Progress } from '../../src/core/progress';
import { HARD_CAP, answer, currentCard, next, startRunner, type RunnerState } from '../../src/core/runner';
import {
  CHOICE_FAMILY,
  CHOICE_RUN_MAX,
  CHOICE_SHARE_FROM,
  CHOICE_SHARE_MAX,
  DAILY_CAP,
  NEW_MAX,
  choiceOnly,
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
import { seeded } from '../helpers/rng';

const START: Day = '2026-12-01';
const lessons = allLessons();
const GAMES: CardType[] = ['match', 'memory'];
const PRACTICE: CardType[] = ['hear', 'build', 'reply'];
const isGame = (c: Card): boolean => GAMES.includes(c.type);
const isChoice = (c: Card): boolean => CHOICE_FAMILY.includes(c.type);
const exercises = (cards: Card[]): Card[] => cards.filter((c) => !['discover', 'scene'].includes(c.type) && !isGame(c));
const fits = (en: string, fr: string): boolean => en.length <= 16 && fr.length <= 16;

/** Les sortes qui doivent apparaître dans les trois premières séances d'une élève à 85 %. */
const BY_SESSION_3: CardType[] = [
  'discover',
  'scene',
  'recognize',
  'truefalse',
  'listen',
  'translate',
  'gap',
  'order',
  'hear',
  'build',
  'reply',
  'speak',
];
/** Et dans les six premières. */
const BY_SESSION_6: CardType[] = ['spell', 'match', 'memory'];

interface Profile {
  seed: number;
  /** Les jours joués, et les séances par jour. */
  days: number;
  perDay?: number;
  /** La part de bonnes réponses. */
  right: number;
  speak?: boolean;
  voice?: boolean;
  /** Elle quitte la séance après ce nombre de cartes. */
  quitAfter?: number;
  /** Elle passe par « faire la leçon » au lieu de la séance du jour. */
  lessons?: boolean;
  /** Une absence : après le jour `at`, `gap` jours sans venir. */
  absence?: { at: number; gap: number };
}

/** Une séance jouée : la progression d'avant, le plan joué, le nombre de cartes montrées, mots dus avant. */
interface Played {
  day: Day;
  before: Progress;
  plan: SessionPlan;
  shown: number;
  due: number;
  voice: boolean;
  raw?: SessionPlan;
}

/**
 * Une élève qui répond juste avec la probabilité donnée (tirage à graine fixe), avec la vraie composition (passée
 * par withoutListen sans voix), le vrai déroulé (cartes ratées remises) et le vrai report des résultats. L'annonce
 * de la séance du jour est comparée au plan composé à chaque séance.
 */
function simulate(profile: Profile): { sessions: Played[]; progress: Progress } {
  const planRng = seeded(profile.seed);
  const learner = seeded(profile.seed * 7919 + 1);
  let p = emptyProgress();
  p.settings.speakCards = profile.speak ?? true;
  const voice = profile.voice ?? true;
  const sessions: Played[] = [];
  let offset = 0;
  for (let d = 0; d < profile.days; d++) {
    if (profile.absence && d === profile.absence.at) offset += profile.absence.gap;
    const day = addDays(START, d + offset);
    for (let k = 0; k < (profile.perDay ?? 1); k++) {
      const lesson = currentLesson(p);
      let plan: SessionPlan;
      if (profile.lessons && lesson) plan = planLesson(p, lesson.id, planRng, day);
      else {
        plan = planDaily(p, day, planRng);
        checkPreview(p, day, plan, `séance ${sessions.length + 1}`);
      }
      const played = voice ? plan : withoutListen(plan, planRng);
      let s: RunnerState = startRunner(played);
      let shown = 0;
      for (let n = 0; n < 200 && !s.done; n++) {
        if (profile.quitAfter !== undefined && shown >= profile.quitAfter) break;
        expect(currentCard(s)).not.toBeNull();
        shown++;
        s = next(answer(s, learner() < profile.right));
      }
      sessions.push({ day, before: p, plan: played, shown, due: dueItems(p, day).length, voice, raw: plan });
      p = applySession(p, played, s.results, day, s.done);
    }
  }
  return { sessions, progress: p };
}

/** L'annonce de la séance du jour : les mêmes nombres que la séance composée. */
function checkPreview(p: Progress, day: Day, plan: SessionPlan, label: string): void {
  const preview = previewDaily(p, day);
  expect(preview.kind, label).toBe(plan.kind === 'review' ? 'review' : 'daily');
  expect(preview.fresh, label).toBe(plan.cards.filter((c) => c.type === 'discover').length);
  expect(preview.scene, label).toBe(plan.cards.some((c) => c.type === 'scene'));
  expect(preview.game, label).toBe(plan.cards.some(isGame));
  const reviewed = exercises(plan.cards).filter((c) => {
    const s = p.items[c.item.id];
    return c.type !== 'speak' && s !== undefined && (plan.kind === 'review' || s.due <= day);
  });
  expect(preview.review, label).toBe(new Set(reviewed.map((c) => c.item.id)).size);
}

/** Les règles de chaque séance jouée, pour tous les profils. */
function checkSession(played: Played, index: number, label: string): void {
  const { plan, before, voice } = played;
  const cards = plan.cards;
  const seq = `${label} : ${cards.map((c) => c.type).join(' ')}`;
  // Une paire (élément, sorte) au plus une fois ; un jeu au plus, en dernier.
  expect(new Set(cards.map((c) => `${c.type}:${c.item.id}`)).size, seq).toBe(cards.length);
  const games = cards.filter(isGame);
  expect(games.length, seq).toBeLessThanOrEqual(1);
  if (games.length === 1) expect(cards.at(-1), seq).toBe(games[0]);
  // Un jeu dès que 4 mots (courts) sont vus, ceux découverts dans la séance compris.
  const words = new Set([
    ...lessons.flatMap((l) => l.items).filter((i) => i.kind === 'word' && fits(i.en, i.fr) && before.items[i.id]).map((i) => i.id),
    ...cards.filter((c) => c.type === 'discover' && c.item.kind === 'word' && fits(c.item.en, c.item.fr)).map((c) => c.item.id),
  ]);
  if (words.size >= 4 && cards.length > 0) expect(games.length, seq).toBe(1);
  // Plafond.
  if (plan.kind !== 'lesson') {
    expect(cards.filter((c) => !isGame(c)).length, seq).toBeLessThanOrEqual(DAILY_CAP);
    expect(played.shown, seq).toBeLessThanOrEqual(HARD_CAP + 1);
  }
  // Jamais deux de même sorte à la suite (hors découvertes groupées), jamais plus de 2 « choix » à la suite.
  let choiceRun = 0;
  let discoverRun = 0;
  cards.forEach((c, i) => {
    choiceRun = isChoice(c) ? choiceRun + 1 : 0;
    discoverRun = c.type === 'discover' ? discoverRun + 1 : 0;
    expect(choiceRun, seq).toBeLessThanOrEqual(CHOICE_RUN_MAX);
    expect(discoverRun, seq).toBeLessThanOrEqual(NEW_MAX);
    if (i > 0 && c.type !== 'discover') expect(c.type, seq).not.toBe(cards[i - 1].type);
  });
  // La part des « choix », à partir de la troisième séance.
  const ex = exercises(cards);
  if (index >= 2 && ex.length >= CHOICE_SHARE_FROM) {
    const choice = ex.filter(isChoice);
    const forced = choice.filter((c) => {
      const s = before.items[c.item.id];
      return s === undefined ? ex.find((o) => o.item.id === c.item.id) === c : choiceOnly(c.item, s, voice);
    });
    const detail = ex.map((c) => `${c.type}:${c.item.id}:${before.items[c.item.id]?.level ?? 'new'}:${before.items[c.item.id]?.misses ?? ''}:${forced.includes(c) ? 'F' : ''}`).join(' ');
    expect(choice.length, `${seq} | ${detail}`).toBeLessThanOrEqual(Math.max(CHOICE_SHARE_MAX * ex.length, forced.length));
  }
  if (cards.length >= 10) expect(new Set(cards.map((c) => c.type)).size, seq).toBeGreaterThanOrEqual(5);
  // Aucune phrase modèle avant que tous les mots de sa leçon soient vus.
  for (const c of cards.filter((x) => x.type === 'hear' || x.type === 'build')) {
    const pattern = PATTERNS.find((x) => x.id === c.item.id.split('#')[0])!;
    for (const item of lessons.find((l) => l.id === pattern.lessonId)!.items) {
      expect(before.items[item.id], `${label} ${c.item.id}`).toBeDefined();
    }
  }
  // Le dernier exercice d'un élément n'est pas redonné d'une séance à l'autre.
  for (const c of ex) {
    const last = before.items[c.item.id]?.last;
    if (c.type !== 'speak' && last) expect(c.type, `${seq} ${c.item.id}`).not.toBe(last);
  }
}

const typesIn = (sessions: Played[], from: number, to: number): Set<CardType> =>
  new Set(sessions.slice(from, to).flatMap((s) => s.plan.cards.map((c) => c.type)));

/** La part des trois nouveaux exercices parmi les exercices des séances données. */
function practiceShare(sessions: Played[]): number {
  const ex = sessions.flatMap((s) => exercises(s.plan.cards));
  return ex.filter((c) => PRACTICE.includes(c.type)).length / ex.length;
}

const SEEDS = [1, 2, 3];

describe('simulation : élève à 85 %, une séance par jour pendant 75 jours', () => {
  for (const seed of SEEDS) {
    it(`graine ${seed}`, () => {
      const { sessions, progress } = simulate({ seed, days: 75, right: 0.85 });
      sessions.forEach((s, i) => checkSession(s, i, `graine ${seed}, séance ${i + 1}`));
      for (const t of BY_SESSION_3) expect(typesIn(sessions, 0, 3), t).toContain(t);
      for (const t of BY_SESSION_6) expect(typesIn(sessions, 0, 6), t).toContain(t);
      expect(practiceShare(sessions.slice(4))).toBeGreaterThanOrEqual(0.2);
      // La pile de mots dus reste contenue.
      expect(sessions[59].due).toBeLessThan(60);
      expect(progress.lessonsDone.length).toBeGreaterThanOrEqual(15);
    });
  }
});

describe('simulation : élèves qui se trompent, 30 jours', () => {
  for (const right of [0.5, 0.3, 0]) {
    for (const seed of SEEDS) {
      it(`${right * 100} % de bonnes réponses, graine ${seed}`, () => {
        const { sessions } = simulate({ seed, days: 30, right });
        sessions.forEach((s, i) => checkSession(s, i, `${right} graine ${seed}, séance ${i + 1}`));
      });
    }
  }
});

describe('simulation : autres façons de venir', () => {
  for (const seed of SEEDS) {
    it(`trois séances par jour pendant 7 jours, graine ${seed}`, () => {
      const { sessions, progress } = simulate({ seed, days: 7, perDay: 3, right: 0.85 });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      expect(progress.lessonsDone.length).toBeGreaterThanOrEqual(5);
    });

    it(`micro coupé, graine ${seed}`, () => {
      const { sessions } = simulate({ seed, days: 30, right: 0.85, speak: false });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      expect(sessions.some((s) => s.plan.cards.some((c) => c.type === 'speak'))).toBe(false);
    });

    it(`sans voix anglaise, graine ${seed}`, () => {
      const { sessions } = simulate({ seed, days: 30, right: 0.85, voice: false });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      for (const t of ['listen', 'spell', 'hear'] as const) {
        expect(sessions.some((s) => s.plan.cards.some((c) => c.type === t))).toBe(false);
      }
    });

    it(`retour après 60 jours d'absence : la pile de mots dus redescend d'un tiers en 20 séances, graine ${seed}`, () => {
      const { sessions } = simulate({ seed, days: 50, right: 0.85, absence: { at: 30, gap: 60 } });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      const back = sessions[30].due;
      expect(back).toBeGreaterThan(30);
      expect(sessions[49].due).toBeLessThanOrEqual((back * 2) / 3);
    });

    it(`élève qui quitte chaque séance après 5 cartes : elle voit des nouveautés et avance, graine ${seed}`, () => {
      const { sessions, progress } = simulate({ seed, days: 20, right: 0.85, quitAfter: 5 });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      for (const s of sessions.slice(0, 10)) {
        const start = s.plan.cards.findIndex((c) => c.type === 'scene' || c.type === 'discover');
        if (start >= 0) expect(start).toBeLessThanOrEqual(3);
      }
      expect(Object.keys(progress.items).length).toBeGreaterThanOrEqual(20);
    });

    it(`élève qui fait la leçon trois fois par jour, graine ${seed}`, () => {
      const { sessions, progress } = simulate({ seed, days: 7, perDay: 3, right: 0.85, lessons: true });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      expect(progress.lessonsDone.length).toBeGreaterThanOrEqual(15);
    });
  }
});

/** Le tableau des premières séances et les chiffres : `SIMULATION=1 npx vitest run simulation`. */
describe.runIf(process.env.SIMULATION)('simulation : tableau pour relire', () => {
  it('les six premières séances et les chiffres', () => {
    const lines: string[] = [];
    for (const right of [0.85, 0.5, 0.3, 0]) {
      const { sessions, progress } = simulate({ seed: 1, days: 75, right });
      if (right === 0.85 || right === 0.3) {
        lines.push(`élève à ${right * 100} % :`);
        sessions.slice(0, 6).forEach((s, i) => lines.push(`  séance ${i + 1} (${s.plan.cards.length}) : ${s.plan.cards.map((c) => c.type).join(' ')}`));
      }
      const sizes = sessions.map((s) => s.plan.cards.length).sort((a, b) => a - b);
      const ex = sessions.slice(2).flatMap((s) => exercises(s.plan.cards));
      const freq = new Map<CardType, number>();
      for (const s of sessions.slice(0, 30)) for (const c of s.plan.cards) freq.set(c.type, (freq.get(c.type) ?? 0) + 1);
      const doneAt = lessons.map((l) => sessions.findIndex((s) => s.before.lessonsDone.includes(l.id)));
      lines.push(
        `${right * 100} % : cartes min ${sizes[0]}, médiane ${sizes[Math.floor(sizes.length / 2)]}, max ${sizes.at(-1)} ; ` +
          `choix ${Math.round((100 * ex.filter(isChoice).length) / ex.length)} %, comprendre/fabriquer/répondre ` +
          `${Math.round(100 * practiceShare(sessions.slice(4)))} % ; dus aux jours 20/40/60/75 : ` +
          `${[19, 39, 59, 74].map((d) => sessions[d].due).join('/')} ; leçons faites après 30 jours ${sessions[30].before.lessonsDone.length}, ` +
          `après 75 jours ${progress.lessonsDone.length}`,
        `  sortes sur 30 séances : ${[...freq].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', ')}`,
        `  séance où chaque leçon est faite : ${doneAt.join(' ')}`,
      );
    }
    const others: [string, Profile][] = [
      ['micro coupé', { seed: 1, days: 30, right: 0.85, speak: false }],
      ['sans voix', { seed: 1, days: 30, right: 0.85, voice: false }],
      ['absence', { seed: 1, days: 50, right: 0.85, absence: { at: 30, gap: 60 } }],
      ['quitte après 5 cartes', { seed: 1, days: 20, right: 0.85, quitAfter: 5 }],
      ['trois séances par jour', { seed: 1, days: 7, perDay: 3, right: 0.85 }],
      ['leçons, trois par jour', { seed: 1, days: 7, perDay: 3, right: 0.85, lessons: true }],
    ];
    for (const [name, profile] of others) {
      const { sessions, progress } = simulate(profile);
      const sizes = sessions.map((s) => s.plan.cards.length).sort((a, b) => a - b);
      const ex = sessions.slice(2).flatMap((s) => exercises(s.plan.cards));
      lines.push(
        `${name} : ${sessions.length} séances, cartes min ${sizes[0]}, médiane ${sizes[Math.floor(sizes.length / 2)]}, max ${sizes.at(-1)} ; ` +
          `choix ${Math.round((100 * ex.filter(isChoice).length) / ex.length)} %, comprendre/fabriquer/répondre ${Math.round(100 * practiceShare(sessions.slice(4)))} % ; ` +
          `mots vus ${Object.keys(progress.items).length}, leçons faites ${progress.lessonsDone.length}` +
          (profile.absence ? ` ; dus au retour ${sessions[30].due}, 20 séances plus tard ${sessions[49].due}` : ''),
      );
    }
    console.log(lines.join('\n'));
  });
});

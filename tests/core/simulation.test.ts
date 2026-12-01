import { describe, expect, it } from 'vitest';
import { allLessons } from '../../src/content';
import { PATTERNS } from '../../src/content/patterns';
import { applySession } from '../../src/core/apply';
import { addDays, type Day } from '../../src/core/dates';
import { INTRO_TYPES, canSpell, gameGroup, spellTarget } from '../../src/core/exercises';
import { emptyProgress, type Progress } from '../../src/core/progress';
import { HARD_CAP, answer, currentCard, next, startRunner, type RunnerState } from '../../src/core/runner';
import {
  CARD_TYPES,
  CHOICE_RUN_MAX,
  CHOICE_SHARE_FROM,
  CHOICE_SHARE_HARD,
  CHOICE_SHARE_MAX,
  DAILY_CAP,
  DISCOVER_RUN,
  GESTURE_OF,
  INTRO_MAX,
  PRACTICE_MAX,
  SHORT_SPELL,
  currentLesson,
  dueItems,
  planDaily,
  planDifficult,
  planLesson,
  previewDaily,
  withoutListen,
  type Card,
  type CardType,
  type Gesture,
  type SessionPlan,
} from '../../src/core/session';
import { isDifficult } from '../../src/core/skills';
import { seeded } from '../helpers/rng';

const START: Day = '2026-12-01';
const lessons = allLessons();
const program = lessons.flatMap((l) => l.items);
const inProgram = new Set(program.map((i) => i.id));
const GAMES: CardType[] = ['match', 'memory'];
const PRACTICE: CardType[] = ['hear', 'build', 'reply'];
const isGame = (c: Card): boolean => GAMES.includes(c.type);
const gesture = (c: Card): Gesture => GESTURE_OF[c.type];
const isChoice = (c: Card): boolean => gesture(c) === 'choisir';
const fits = (en: string, fr: string): boolean => en.length <= 16 && fr.length <= 16;

/** Le jeu final : la dernière carte, quand c'est un jeu. */
const finalGame = (cards: Card[]): Card | null => (cards.length > 0 && isGame(cards.at(-1)!) ? cards.at(-1)! : null);
/** Les exercices : tout sauf les cartes « suivre » (découvrir, scène) et le jeu final ; le jeu du milieu compte. */
const exercises = (cards: Card[]): Card[] => {
  const end = finalGame(cards);
  return cards.filter((c) => gesture(c) !== 'suivre' && c !== end);
};
/** La plus longue suite de cartes « choisir ». */
function longestChoiceRun(cards: Card[]): number {
  let best = 0;
  let run = 0;
  for (const c of cards) {
    run = isChoice(c) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}
const share = (cards: Card[]): number => {
  const ex = exercises(cards);
  return ex.length === 0 ? 0 : ex.filter(isChoice).length / ex.length;
};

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
  /** Tous les `difficultEvery` jours, après la séance du jour, elle appuie sur « Les revoir maintenant ». */
  difficultEvery?: number;
}

/** Une séance : la progression d'avant, le plan, les cartes jouées dans l'ordre, les mots dus avant. */
interface Played {
  day: Day;
  before: Progress;
  plan: SessionPlan;
  /** Les cartes montrées, dans l'ordre (cartes remises comprises). */
  seq: Card[];
  finished: boolean;
  due: number;
  voice: boolean;
  /** Le jour où chaque élément a été découvert (tenu par la simulation, pas par le planificateur). */
  found: Map<string, Day>;
  /** Les cartes ratées au premier essai parmi celles qu'on remet, et parmi elles les « choisir ». */
  failed: number;
  failedChoice: number;
}

/**
 * Une élève qui répond juste avec la probabilité donnée (tirage à graine fixe), avec la vraie composition (passée
 * par withoutListen sans voix), le vrai déroulé (cartes ratées remises) et le vrai report des résultats. L'annonce
 * de la séance du jour (avec et sans voix) est comparée au plan composé à chaque séance.
 */
function simulate(profile: Profile): { sessions: Played[]; progress: Progress } {
  const planRng = seeded(profile.seed);
  const learner = seeded(profile.seed * 7919 + 1);
  let p = emptyProgress();
  p.settings.speakCards = profile.speak ?? true;
  const voice = profile.voice ?? true;
  const sessions: Played[] = [];
  const found = new Map<string, Day>();
  /** Joue une séance avec le vrai déroulé, la note et retient ce que la séance a montré. */
  const play = (plan: SessionPlan, day: Day): void => {
    const played = voice ? plan : withoutListen(plan, planRng);
    let s: RunnerState = startRunner(played);
    const seq: Card[] = [];
    for (let n = 0; n < 200 && !s.done; n++) {
      if (profile.quitAfter !== undefined && seq.length >= profile.quitAfter) break;
      const c = currentCard(s);
      expect(c).not.toBeNull();
      seq.push(c!);
      s = next(answer(s, learner() < profile.right));
    }
    const missed = s.results.filter((r) => !r.correct && !['speak', 'discover', 'scene', 'match', 'memory'].includes(r.type));
    sessions.push({
      day,
      before: p,
      plan: played,
      seq,
      finished: s.done,
      due: dueItems(p, day).length,
      voice,
      found: new Map(found),
      failed: missed.length,
      failedChoice: missed.filter((r) => GESTURE_OF[r.type] === 'choisir').length,
    });
    p = applySession(p, played, s.results, day, s.done);
    // Comme l'écran de séance : un « Nouveau jeu » montré ne revient plus.
    const shown = seq.map((c) => c.type as string).filter((t) => INTRO_TYPES.includes(t) && !p.seenIntros.includes(t));
    p = { ...p, seenIntros: [...p.seenIntros, ...new Set(shown)] };
    for (const id of Object.keys(p.items)) if (!found.has(id)) found.set(id, day);
  };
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
        checkPreview(p, day, plan, true, `séance ${sessions.length + 1}`);
        checkPreview(p, day, withoutListen(plan, planRng), false, `séance ${sessions.length + 1} sans voix`);
      }
      play(plan, day);
    }
    if (profile.difficultEvery !== undefined && (d + 1) % profile.difficultEvery === 0) {
      const plan = planDifficult(p, planRng);
      if (plan.cards.length > 0) play(plan, day);
    }
  }
  return { sessions, progress: p };
}

/** L'annonce de la séance du jour : les mêmes nombres que la séance composée (avec ou sans voix). */
function checkPreview(p: Progress, day: Day, plan: SessionPlan, voice: boolean, label: string): void {
  const preview = previewDaily(p, day, voice);
  expect(preview.kind, label).toBe(plan.kind === 'review' ? 'review' : 'daily');
  expect(preview.fresh, label).toBe(plan.cards.filter((c) => c.type === 'discover').length);
  expect(preview.scene, label).toBe(plan.cards.some((c) => c.type === 'scene'));
  expect(preview.game, label).toBe(plan.cards.some(isGame));
  const reviewed = plan.cards.filter((c) => {
    const s = p.items[c.item.id];
    return !['speak', 'discover'].includes(c.type) && !isGame(c) && s !== undefined && (plan.kind === 'review' || s.due <= day);
  });
  expect(preview.review, label).toBe(new Set(reviewed.map((c) => c.item.id)).size);
}

/** La part maximale de « choisir » : 65 % quand plus de la moitié des éléments de la séance résistent, sinon 55 %. */
function choiceLimit(played: Played): number {
  const ids = [...new Set(played.plan.cards.filter((c) => inProgram.has(c.item.id) && !isGame(c)).map((c) => c.item.id))];
  const hard = ids.filter((id) => played.before.items[id] !== undefined && isDifficult(played.before.items[id]));
  return hard.length * 2 > ids.length ? CHOICE_SHARE_HARD : CHOICE_SHARE_MAX;
}

/** Les règles de suite, pour la séance prévue comme pour la séance jouée. */
function checkSequence(cards: Card[], limit: number, shareAlways: boolean, label: string): void {
  const seq = `${label} : ${cards.map((c) => c.type).join(' ')}`;
  let discoverRun = 0;
  cards.forEach((c, i) => {
    discoverRun = c.type === 'discover' ? discoverRun + 1 : 0;
    expect(discoverRun, seq).toBeLessThanOrEqual(DISCOVER_RUN);
    if (i > 0 && c.type !== 'discover') expect(c.type, seq).not.toBe(cards[i - 1].type);
  });
  expect(longestChoiceRun(cards), seq).toBeLessThanOrEqual(CHOICE_RUN_MAX);
  const ex = exercises(cards);
  if (shareAlways || ex.length >= CHOICE_SHARE_FROM) {
    expect(ex.filter(isChoice).length, `${seq} | ${ex.map(gesture).join(' ')}`).toBeLessThanOrEqual(limit * ex.length + 1e-9);
  }
}

/** Les phrases modèles : la leçon du modèle et toutes celles d'avant vues en entier avant la séance. */
function patternKnown(c: Card, before: Progress): boolean {
  const pattern = PATTERNS.find((x) => x.id === c.item.id.split('#')[0])!;
  const rank = lessons.findIndex((l) => l.id === pattern.lessonId);
  return lessons.slice(0, rank + 1).every((l) => l.items.every((item) => before.items[item.id] !== undefined));
}

/** Les règles de chaque séance, pour tous les profils. */
function checkSession(played: Played, index: number, label: string): void {
  const { plan, before, seq, day } = played;
  const cards = plan.cards;
  const text = `${label} : ${cards.map((c) => c.type).join(' ')}`;
  // « Les revoir maintenant » est exemptée de la part de « choisir » (pas des suites).
  const limit = plan.kind === 'extra' ? 1 : choiceLimit(played);
  // Décisions 2 et 4 : sur la séance prévue et sur la séance jouée. La première séance d'une élève toute neuve suit
  // la part maximale quelle que soit sa taille.
  checkSequence(cards, limit, index === 0, `${label} prévue`);
  checkSequence(seq, limit, index === 0 && played.finished, `${label} jouée`);
  // Au moins 3 gestes dans toute séance de 8 exercices ou plus, prévue comme jouée.
  for (const [name, list] of [['prévue', cards], ['jouée', seq]] as const) {
    const ex = exercises(list);
    if (ex.length >= 8) expect(new Set(ex.map(gesture)).size, `${label} ${name} : ${ex.map(gesture).join(' ')}`).toBeGreaterThanOrEqual(3);
  }
  // Une paire (élément, sorte) au plus une fois.
  expect(new Set(cards.map((c) => `${c.type}:${c.item.id}`)).size, text).toBe(cards.length);
  // Chaque nouveauté du jour est découverte avant tout exercice sur elle (jeux compris), prévue comme jouée.
  for (const list of [cards, seq]) {
    for (const d of list.filter((c) => c.type === 'discover')) {
      const at = list.indexOf(d);
      list.forEach((c, i) => {
        if (c !== d && (c.item.id === d.item.id || (c.group ?? []).some((w) => w.id === d.item.id))) expect(i, `${text} ${d.item.id}`).toBeGreaterThan(at);
      });
    }
  }
  // Au plus INTRO_MAX « Nouveau jeu » (sortes pas encore présentées) par séance prévue.
  const intros = new Set(cards.map((c) => c.type as string).filter((t) => INTRO_TYPES.includes(t) && !before.seenIntros.includes(t)));
  expect(intros.size, `${text} | ${[...intros].join(' ')}`).toBeLessThanOrEqual(INTRO_MAX);
  // Les jeux : au plus deux, jamais sur les mêmes mots ; un jeu qui n'est pas en dernier est des paires cachées, jamais
  // remis ; relier toujours en dernier.
  const games = cards.filter(isGame);
  expect(games.length, text).toBeLessThanOrEqual(2);
  for (const g of games) {
    expect(seq.filter((c) => c === g).length, text).toBeLessThanOrEqual(1);
    if (g !== cards.at(-1)) expect(g.type, text).toBe('memory');
  }
  if (games.length === 2) {
    const sets = games.map((g) => g.group!.map((i) => i.id).sort().join(','));
    expect(sets[0], text).not.toBe(sets[1]);
  }
  // Un jeu au moins dès que 4 mots (courts) sont vus, ceux découverts dans la séance compris ; un jeu final quand
  // 4 autres mots que ceux du jeu du milieu existent, et jamais sinon (jamais deux fois les mêmes mots).
  const known = program.filter(
    (i) => before.items[i.id] !== undefined || cards.some((c) => c.type === 'discover' && c.item.id === i.id),
  );
  const words = gameGroup([known], seeded(1));
  if (plan.kind !== 'extra') {
    if (words.length >= 4 && cards.length > 0) expect(games.length, text).toBeGreaterThanOrEqual(1);
    const mid = games.find((g) => g !== cards.at(-1));
    if (mid) {
      const used = new Set(mid.group!.map((i) => i.id));
      const others = gameGroup([known.filter((i) => !used.has(i.id))], seeded(1)).length;
      const end = finalGame(cards);
      expect(end !== null, `${text} | ${others} autres mots`).toBe(others >= 4);
      for (const w of end?.group ?? []) expect(used.has(w.id), text).toBe(false);
    }
  } else {
    for (const g of games) expect(g, text).not.toBe(cards.at(-1));
  }
  // Plafonds.
  if (plan.kind !== 'lesson') {
    expect(cards.filter((c) => !isGame(c)).length, text).toBeLessThanOrEqual(DAILY_CAP);
    expect(seq.filter((c) => !isGame(c)).length, text).toBeLessThanOrEqual(HARD_CAP);
  }
  // Au plus 2 comprendre, 2 fabriquer, 2 répondre.
  for (const t of PRACTICE) expect(cards.filter((c) => c.type === t).length, `${text} ${t}`).toBeLessThanOrEqual(PRACTICE_MAX);
  // Une phrase modèle seulement quand tous les mots de sa leçon et des leçons d'avant sont vus avant la séance.
  for (const c of cards.filter((x) => x.type === 'hear' || x.type === 'build')) expect(patternKnown(c, before), `${label} ${c.item.id}`).toBe(true);
  // Le jour de la découverte (dans cette séance ou une séance plus tôt le même jour) : jamais traduire ; épeler
  // seulement un mot court, après un autre exercice du même mot.
  for (const list of [cards, seq]) {
    list.forEach((c, i) => {
      const foundToday = before.items[c.item.id] === undefined || played.found.get(c.item.id) === day;
      if (!inProgram.has(c.item.id) || !foundToday) return;
      expect(c.type, `${text} ${c.item.id}`).not.toBe('translate');
      if (c.type === 'spell') {
        expect(canSpell(c.item) && spellTarget(c.item).length <= SHORT_SPELL, `${text} ${c.item.id}`).toBe(true);
        if (before.items[c.item.id] === undefined) {
          const earlier = list.slice(0, i).some((o) => o.item.id === c.item.id && gesture(o) === 'choisir');
          expect(earlier, `${text} ${c.item.id}`).toBe(true);
        }
      }
    });
  }
  // Le dernier exercice d'un élément n'est pas redonné d'une séance à l'autre.
  for (const c of exercises(cards)) {
    const last = before.items[c.item.id]?.last;
    if (c.type !== 'speak' && !isGame(c) && last) expect(c.type, `${text} ${c.item.id}`).not.toBe(last);
  }
  // La première séance d'une élève toute neuve : au moins une carte « assembler » quand la voix anglaise est là.
  if (index === 0 && played.voice && cards.some((c) => c.type === 'discover')) {
    expect(exercises(cards).some((c) => gesture(c) === 'assembler'), text).toBe(true);
  }
}

const typesIn = (sessions: Played[], from: number, to: number): Set<CardType> =>
  new Set(sessions.slice(from, to).flatMap((s) => s.plan.cards.map((c) => c.type)));

/** La part des trois exercices de phrases parmi les exercices des séances données. */
function practiceShare(sessions: Played[]): number {
  const ex = sessions.flatMap((s) => exercises(s.plan.cards));
  return ex.filter((c) => PRACTICE.includes(c.type)).length / ex.length;
}

/** Les leçons faites au début du jour `d` (compté à partir de 0) d'une simulation d'une séance par jour. */
const lessonsAt = (sessions: Played[], d: number): number => sessions[d].before.lessonsDone.length;

const SEEDS = [1, 2, 3];

const LEARNERS = [0.85, 0.5, 0.3, 0];

describe('simulation : élèves de tous niveaux, une séance par jour pendant 75 jours', () => {
  for (const right of LEARNERS) {
    for (const seed of SEEDS) {
      it(`${right * 100} % de bonnes réponses, graine ${seed}`, () => {
        const { sessions, progress } = simulate({ seed, days: 75, right });
        sessions.forEach((s, i) => checkSession(s, i, `${right} graine ${seed}, séance ${i + 1}`));
        if (right === 0.85) {
          // Toutes les sortes en 4 séances (au plus deux « Nouveau jeu » par séance), épeler en 2, les deux jeux en 6.
          for (const t of CARD_TYPES.filter((x) => !GAMES.includes(x))) expect(typesIn(sessions, 0, 4), t).toContain(t);
          expect(typesIn(sessions, 0, 2)).toContain('spell');
          for (const t of GAMES) expect(typesIn(sessions, 0, 6), t).toContain(t);
          // 4 gestes dès la troisième séance.
          sessions.slice(2).forEach((s, i) => {
            const g = new Set(exercises(s.plan.cards).map(gesture));
            expect(g.size, `séance ${i + 3} : ${[...g].join(' ')}`).toBeGreaterThanOrEqual(4);
          });
          expect(practiceShare(sessions.slice(4))).toBeGreaterThanOrEqual(0.2);
          expect(sessions[59].due).toBeLessThan(60);
          expect(lessonsAt(sessions, 30)).toBeGreaterThanOrEqual(9);
        }
        if (right === 0.3) {
          // Elle reçoit encore des nouveautés entre le jour 45 et le jour 60, et avance.
          const fresh = sessions.slice(45, 60).flatMap((s) => s.plan.cards.filter((c) => c.type === 'discover'));
          expect(fresh.length).toBeGreaterThan(0);
          expect(progress.lessonsDone.length).toBeGreaterThan(lessonsAt(sessions, 30));
        }
      });
    }
  }
});

describe('simulation : autres façons de venir', () => {
  for (const seed of SEEDS) {
    it(`trois séances par jour pendant 7 jours, graine ${seed}`, () => {
      const { sessions, progress } = simulate({ seed, days: 7, perDay: 3, right: 0.85 });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      expect(progress.lessonsDone.length).toBeGreaterThanOrEqual(4);
    });

    it(`micro coupé, graine ${seed}`, () => {
      const { sessions } = simulate({ seed, days: 30, right: 0.85, speak: false });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      expect(sessions.some((s) => s.plan.cards.some((c) => c.type === 'speak'))).toBe(false);
      // La première séance sans micro : au plus 55 % de « choisir » parmi ses exercices, prévue et jouée, et une
      // carte « assembler ».
      for (const list of [sessions[0].plan.cards, sessions[0].seq]) {
        const ex = exercises(list);
        expect(ex.filter(isChoice).length, ex.map((c) => c.type).join(' ')).toBeLessThanOrEqual(CHOICE_SHARE_MAX * ex.length);
        expect(ex.some((c) => gesture(c) === 'assembler')).toBe(true);
      }
    });

    it(`élève en difficulté qui appuie sur « Les revoir maintenant » tous les 5 jours, graine ${seed}`, () => {
      const { sessions } = simulate({ seed, days: 60, right: 0.3, difficultEvery: 5 });
      sessions.forEach((s, i) => checkSession(s, i, `séance ${i + 1}`));
      const extra = sessions.filter((s) => s.plan.kind === 'extra');
      expect(extra.length).toBeGreaterThanOrEqual(10);
      for (const s of extra) {
        const text = s.plan.cards.map((c) => c.type).join(' ');
        // Les 10 mots qui ont le plus résisté (au plus) : chacun a au moins une carte, aucun n'est laissé de côté.
        const hard = program
          .filter((i) => s.before.items[i.id] !== undefined && isDifficult(s.before.items[i.id]))
          .map((item, order) => ({ item, order, misses: s.before.items[item.id].misses }))
          .sort((a, b) => b.misses - a.misses || a.order - b.order)
          .map((x) => x.item.id)
          .slice(0, 10);
        const kept = new Set(s.plan.cards.filter((c) => !isGame(c)).map((c) => c.item.id));
        expect([...kept].sort(), text).toEqual([...hard].sort());
        // Jouée : au plus HARD_CAP cartes plus les jeux.
        expect(s.seq.filter((c) => !isGame(c)).length, text).toBeLessThanOrEqual(HARD_CAP);
        expect(longestChoiceRun(s.seq), text).toBeLessThanOrEqual(CHOICE_RUN_MAX);
      }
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

/**
 * Le tableau des premières séances et les chiffres, écrits dans la console seulement (rien sur le disque). Commande
 * exacte, depuis le dossier du projet : `SIMULATION=1 npx vitest run tests/core/simulation.test.ts`.
 */
describe.runIf(process.env.SIMULATION)('simulation : tableau pour relire', () => {
  it('les premières séances jouées et les chiffres', () => {
    const lines: string[] = [];
    const median = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
    const range = (list: number[]): string => `${Math.min(...list)} / ${median(list)} / ${Math.max(...list)}`;
    const pct = (x: number): string => `${Math.round(100 * x)} %`;
    const profiles: [string, Profile][] = [
      ...LEARNERS.map((right): [string, Profile] => [`${right * 100} %, 75 jours`, { seed: 1, days: 75, right }]),
      ['3 séances par jour, 7 jours', { seed: 1, days: 7, perDay: 3, right: 0.85 }],
      ['micro coupé, 30 jours', { seed: 1, days: 30, right: 0.85, speak: false }],
      ['sans voix, 30 jours', { seed: 1, days: 30, right: 0.85, voice: false }],
      ['absence de 60 jours', { seed: 1, days: 50, right: 0.85, absence: { at: 30, gap: 60 } }],
      ['quitte après 5 cartes, 20 jours', { seed: 1, days: 20, right: 0.85, quitAfter: 5 }],
      ['leçons 3 par jour, 7 jours', { seed: 1, days: 7, perDay: 3, right: 0.85, lessons: true }],
      ['30 %, revoir tous les 5 jours, 60 jours', { seed: 1, days: 60, right: 0.3, difficultEvery: 5 }],
    ];
    lines.push(
      '| Profil | Choisir prévu / joué | Plus longue suite prévue / jouée | Gestes par séance (min / médiane) | Cartes prévues (min / méd / max) | Cartes jouées (min / méd / max) | Leçons j30 / j75 | Nouveautés par 10 séances | Pile de mots dus |',
      '|---|---|---|---|---|---|---|---|---|',
    );
    for (const [name, profile] of profiles) {
      const { sessions, progress } = simulate(profile);
      if (name.startsWith('85') || name.startsWith('30 %, 75') || name.startsWith('micro')) {
        lines.push('', `${name} : premières séances jouées`);
        sessions.slice(0, 4).forEach((s, i) => lines.push(`  ${i + 1} (${s.seq.length}) : ${s.seq.map((c) => c.type).join(' ')}`));
        sessions.slice(0, 4).forEach((s, i) => lines.push(`  ${i + 1} gestes : ${s.seq.map(gesture).join(' ')}`));
        lines.push('');
      }
      const daily = sessions.filter((s) => s.plan.kind !== 'extra');
      const planned = daily.flatMap((s) => exercises(s.plan.cards));
      const played = daily.flatMap((s) => exercises(s.seq));
      const gestures = daily.map((s) => new Set(exercises(s.plan.cards).map(gesture)).size);
      const fresh: number[] = [];
      for (let i = 0; i < daily.length; i += 10) {
        fresh.push(daily.slice(i, i + 10).reduce((n, s) => n + s.plan.cards.filter((c) => c.type === 'discover').length, 0));
      }
      const perDay = profile.perDay ?? 1;
      const at = (d: number): string => (daily[d * perDay] ? String(daily[d * perDay].before.lessonsDone.length) : '-');
      const dues = [0, 10, 20, 30, 40, 50, 60, 70].filter((d) => daily[d * perDay]).map((d) => `j${d} ${daily[d * perDay].due}`);
      lines.push(
        `| ${name} | ${pct(planned.filter(isChoice).length / planned.length)} / ${pct(played.filter(isChoice).length / played.length)} | ` +
          `${Math.max(...sessions.map((s) => longestChoiceRun(s.plan.cards)))} / ${Math.max(...sessions.map((s) => longestChoiceRun(s.seq)))} | ` +
          `${Math.min(...gestures)} / ${median(gestures)} | ${range(daily.map((s) => s.plan.cards.length))} | ${range(daily.map((s) => s.seq.length))} | ` +
          `${at(30)} / ${progress.lessonsDone.length} | ${fresh.join(' ')} | ${dues.join(', ')} |`,
      );
      if (profile.absence) lines.push(`  absence : ${daily[30].due} dus au retour, ${daily[49].due} vingt séances plus tard`);
      // Les cartes ratées au premier essai (sortes remises) et celles qui sont revenues.
      const failed = sessions.reduce((n, s) => n + s.failed, 0);
      const back = sessions.reduce((n, s) => n + (s.seq.length - new Set(s.seq).size), 0);
      const failedChoice = sessions.reduce((n, s) => n + s.failedChoice, 0);
      const backChoice = sessions.reduce((n, s) => n + s.seq.filter((c, i) => isChoice(c) && s.seq.indexOf(c) < i).length, 0);
      lines.push(
        `  comprendre, fabriquer, répondre dès la séance 5 : ${pct(practiceShare(daily.slice(4)))} ; ` +
          `cartes ratées revenues : ${back} sur ${failed} (« choisir » : ${backChoice} sur ${failedChoice})`,
      );
      const worst = Math.max(...daily.map((s) => share(s.plan.cards)));
      lines.push(`  part de « choisir » la plus haute dans une séance prévue : ${pct(worst)}`);
      const intros = sessions.map((s) => new Set(s.plan.cards.map((c) => c.type as string).filter((t) => INTRO_TYPES.includes(t) && !s.before.seenIntros.includes(t))).size);
      lines.push(`  « Nouveau jeu » par séance (10 premières) : ${intros.slice(0, 10).join(' ')}`);
      const extra = sessions.filter((s) => s.plan.kind === 'extra');
      if (extra.length > 0) {
        lines.push(
          `  « Les revoir maintenant » (${extra.length}) : choisir prévu ${pct(extra.flatMap((s) => exercises(s.plan.cards)).filter(isChoice).length / extra.flatMap((s) => exercises(s.plan.cards)).length)}, ` +
            `cartes jouées ${range(extra.map((s) => s.seq.length))}, jeux ${extra.map((s) => s.plan.cards.filter(isGame).length).join(' ')}`,
        );
        extra.slice(0, 3).forEach((s) => lines.push(`    ${s.seq.map((c) => c.type).join(' ')}`));
      }
    }
    console.log(lines.join('\n'));
  });
});

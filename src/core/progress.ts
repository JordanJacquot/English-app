import { sceneOf } from '../content/dialogues';
import type { Day } from './dates';
import { CARD_TYPES, type CardType } from './session';
import { SKILLS, SKILL_WINDOW, skillLevel, type Skill } from './skills';
import type { ItemState } from './srs';

export interface Settings {
  textSize: 'normal' | 'grand' | 'tres-grand';
  slowVoice: boolean;
  speakCards: boolean;
  theme: 'jour' | 'nuit';
}

export interface Progress {
  version: 1;
  /** Clé = identifiant d'élément ; présent = « appris ». */
  items: Record<string, ItemState>;
  /** Identifiants de leçon, sans doublon. */
  lessonsDone: string[];
  /** Sans doublon. */
  daysVisited: Day[];
  lastDailyDone: Day | null;
  settings: Settings;
  /** Les exercices dont l'écran « Nouveau jeu » a déjà été montré, sans doublon. */
  seenIntros: string[];
  /** Identifiants des petites conversations faites, sans doublon. */
  dialoguesDone: string[];
  /** Identifiants des scènes écoutées en entier, sans doublon. */
  scenesHeard: string[];
  /** Par compétence, les derniers essais (« 1 » réussi, « 0 » raté), du plus ancien au plus récent, au plus 40. */
  skills: Record<Skill, string>;
  /**
   * Par compétence, le meilleur niveau (0 à 5) jamais atteint : l'écran « Progrès » ne montre jamais une jauge plus
   * d'un cran sous ce niveau, pour qu'un mauvais jour ne fasse pas reculer ce qu'elle a déjà vu.
   */
  bestSkills: Record<Skill, number>;
  /**
   * Les identifiants des dernières cartes comprendre, fabriquer et répondre jouées, sans doublon, la plus récente à
   * la fin, au plus RECENT_MAX : la séance suivante évite ces phrases et répliques quand elle peut.
   */
  recent: string[];
}

/** Le nombre de phrases et répliques retenues dans `recent`. */
export const RECENT_MAX = 12;

export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

const KEY = 'progress-v1';
const TEXT_SIZES: readonly Settings['textSize'][] = ['normal', 'grand', 'tres-grand'];

function emptySkills(): Record<Skill, string> {
  return { ecoute: '', lecture: '', ecriture: '', parole: '' };
}

function emptyBest(): Record<Skill, number> {
  return { ecoute: 0, lecture: 0, ecriture: 0, parole: 0 };
}

function defaultSettings(): Settings {
  return { textSize: 'grand', slowVoice: false, speakCards: true, theme: 'jour' };
}

export function emptyProgress(): Progress {
  return {
    version: 1,
    items: {},
    lessonsDone: [],
    daysVisited: [],
    lastDailyDone: null,
    settings: defaultSettings(),
    seenIntros: [],
    dialoguesDone: [],
    scenesHeard: [],
    skills: emptySkills(),
    bestSkills: emptyBest(),
    recent: [],
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Vrai pour un vrai jour du calendrier au format AAAA-MM-JJ. */
function isDay(v: unknown): v is Day {
  if (typeof v !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

function repairItem(v: unknown): ItemState | null {
  if (!isRecord(v)) return null;
  const { level, due, known, misses, last } = v;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > 5) return null;
  if (!isDay(due)) return null;
  return {
    level: level as ItemState['level'],
    due,
    known: level === 5 && known === true,
    misses: typeof misses === 'number' && Number.isInteger(misses) && misses >= 0 ? misses : 0,
    last: CARD_TYPES.includes(last as CardType) ? (last as CardType) : null,
  };
}

function uniqueStrings(v: unknown, keep: (s: unknown) => boolean): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && keep(x)))];
}

function repairSettings(v: unknown): Settings {
  const out = defaultSettings();
  if (!isRecord(v)) return out;
  if (TEXT_SIZES.includes(v.textSize as Settings['textSize'])) out.textSize = v.textSize as Settings['textSize'];
  if (typeof v.slowVoice === 'boolean') out.slowVoice = v.slowVoice;
  if (typeof v.speakCards === 'boolean') out.speakCards = v.speakCards;
  if (v.theme === 'jour' || v.theme === 'nuit') out.theme = v.theme;
  return out;
}

/** Les quatre historiques de compétence : une suite de « 1 » et de « 0 » d'au plus SKILL_WINDOW, sinon vide. */
function repairSkills(v: unknown): Record<Skill, string> {
  const out = emptySkills();
  if (!isRecord(v)) return out;
  const valid = new RegExp(`^[01]{0,${SKILL_WINDOW}}$`);
  for (const skill of SKILLS) {
    const h = v[skill];
    if (typeof h === 'string' && valid.test(h)) out[skill] = h;
  }
  return out;
}

/**
 * Les meilleurs niveaux : un entier de 0 à 5, sinon 0 ; jamais sous le niveau que donne l'historique réparé (une
 * sauvegarde d'avant ce champ garde ainsi ce qu'elle a déjà atteint).
 */
function repairBest(v: unknown, skills: Record<Skill, string>): Record<Skill, number> {
  const out = emptyBest();
  for (const skill of SKILLS) {
    const b = isRecord(v) ? v[skill] : undefined;
    const kept = typeof b === 'number' && Number.isInteger(b) && b >= 0 && b <= 5 ? b : 0;
    out[skill] = Math.max(kept, skillLevel(skills[skill]));
  }
  return out;
}

/**
 * Garde ce qui est valide, répare le reste. Ne lève jamais d'exception. La scène d'une leçon déjà faite compte comme
 * écoutée : une ancienne sauvegarde ne se la voit pas imposer après coup.
 */
export function repair(raw: unknown): Progress {
  if (!isRecord(raw)) return emptyProgress();
  const items: Record<string, ItemState> = {};
  if (isRecord(raw.items)) {
    for (const [id, v] of Object.entries(raw.items)) {
      const item = repairItem(v);
      if (item) items[id] = item;
    }
  }
  const lessonsDone = uniqueStrings(raw.lessonsDone, () => true);
  const scenesHeard = uniqueStrings(raw.scenesHeard, () => true);
  for (const lessonId of lessonsDone) {
    const scene = sceneOf(lessonId);
    if (scene && !scenesHeard.includes(scene.id)) scenesHeard.push(scene.id);
  }
  const skills = repairSkills(raw.skills);
  return {
    version: 1,
    items,
    lessonsDone,
    daysVisited: uniqueStrings(raw.daysVisited, isDay),
    lastDailyDone: isDay(raw.lastDailyDone) ? raw.lastDailyDone : null,
    settings: repairSettings(raw.settings),
    seenIntros: uniqueStrings(raw.seenIntros, () => true),
    dialoguesDone: uniqueStrings(raw.dialoguesDone, () => true),
    scenesHeard,
    skills,
    bestSkills: repairBest(raw.bestSkills, skills),
    recent: uniqueStrings(raw.recent, () => true).slice(-RECENT_MAX),
  };
}

export async function loadProgress(store: KeyValueStore): Promise<Progress> {
  try {
    const text = await store.get(KEY);
    if (text === null) return emptyProgress();
    return repair(JSON.parse(text));
  } catch {
    return emptyProgress();
  }
}

export async function saveProgress(store: KeyValueStore, p: Progress): Promise<void> {
  try {
    await store.set(KEY, JSON.stringify(p));
  } catch {
    // L'enregistrement a échoué : on continue sans bloquer l'élève.
  }
}

export function learnedCount(p: Progress): number {
  return Object.keys(p.items).length;
}

export function daysCount(p: Progress): number {
  return p.daysVisited.length;
}

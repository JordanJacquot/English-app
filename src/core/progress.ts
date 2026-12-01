import type { Day } from './dates';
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
}

export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

const KEY = 'progress-v1';
const TEXT_SIZES: readonly Settings['textSize'][] = ['normal', 'grand', 'tres-grand'];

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
  const { level, due, known } = v;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > 5) return null;
  if (!isDay(due)) return null;
  return { level: level as ItemState['level'], due, known: level === 5 && known === true };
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

/** Garde ce qui est valide, répare le reste. Ne lève jamais d'exception. */
export function repair(raw: unknown): Progress {
  if (!isRecord(raw)) return emptyProgress();
  const items: Record<string, ItemState> = {};
  if (isRecord(raw.items)) {
    for (const [id, v] of Object.entries(raw.items)) {
      const item = repairItem(v);
      if (item) items[id] = item;
    }
  }
  return {
    version: 1,
    items,
    lessonsDone: uniqueStrings(raw.lessonsDone, () => true),
    daysVisited: uniqueStrings(raw.daysVisited, isDay),
    lastDailyDone: isDay(raw.lastDailyDone) ? raw.lastDailyDone : null,
    settings: repairSettings(raw.settings),
    seenIntros: uniqueStrings(raw.seenIntros, () => true),
    dialoguesDone: uniqueStrings(raw.dialoguesDone, () => true),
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

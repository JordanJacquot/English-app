import { describe, expect, it } from 'vitest';
import {
  daysCount,
  emptyProgress,
  learnedCount,
  loadProgress,
  repair,
  saveProgress,
  type KeyValueStore,
  type Progress,
} from '../../src/core/progress';

function fakeStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    async get(key) {
      return key in data ? data[key] : null;
    },
    async set(key, value) {
      data[key] = value;
    },
  };
}

function sample(): Progress {
  return {
    version: 1,
    items: {
      a: { level: 2, due: '2026-12-03', known: false },
      b: { level: 5, due: '2027-01-01', known: true },
    },
    lessonsDone: ['l1', 'l2'],
    daysVisited: ['2026-12-01', '2026-12-02'],
    lastDailyDone: '2026-12-02',
    settings: { textSize: 'tres-grand', slowVoice: true, speakCards: false, theme: 'jour' },
    seenIntros: ['truefalse', 'match'],
    dialoguesDone: ['t1-d1'],
  };
}

describe('emptyProgress', () => {
  it('prend les réglages par défaut', () => {
    const p = emptyProgress();
    expect(p.settings).toEqual({ textSize: 'grand', slowVoice: false, speakCards: true, theme: 'jour' });
    expect(p.items).toEqual({});
    expect(p.lastDailyDone).toBeNull();
    expect(p.seenIntros).toEqual([]);
    expect(p.dialoguesDone).toEqual([]);
  });
});

describe('loadProgress / saveProgress', () => {
  it('aller-retour : rend un objet égal', async () => {
    const store = fakeStore();
    await saveProgress(store, sample());
    expect(await loadProgress(store)).toEqual(sample());
    expect(store.data['progress-v1']).toBeDefined();
  });

  it('magasin vide : rend une progression vide', async () => {
    expect(await loadProgress(fakeStore())).toEqual(emptyProgress());
  });

  it('texte illisible : rend une progression vide sans exception', async () => {
    const store = fakeStore({ 'progress-v1': '{pas du json' });
    expect(await loadProgress(store)).toEqual(emptyProgress());
  });

  it('un get qui rejette : rend une progression vide', async () => {
    const store: KeyValueStore = {
      get: () => Promise.reject(new Error('panne')),
      set: async () => {},
    };
    expect(await loadProgress(store)).toEqual(emptyProgress());
  });

  it('un set qui rejette : saveProgress se résout', async () => {
    const store: KeyValueStore = {
      get: async () => null,
      set: () => Promise.reject(new Error('panne')),
    };
    await expect(saveProgress(store, sample())).resolves.toBeUndefined();
  });
});

describe('repair', () => {
  it('rend une progression vide pour null, un nombre ou un tableau', () => {
    expect(repair(null)).toEqual(emptyProgress());
    expect(repair(42)).toEqual(emptyProgress());
    expect(repair([])).toEqual(emptyProgress());
  });

  it('garde un contenu valide tel quel', () => {
    expect(repair(sample())).toEqual(sample());
  });

  it('retire les éléments invalides et garde les autres', () => {
    const raw = {
      ...sample(),
      items: {
        ok: { level: 3, due: '2026-12-05', known: false },
        niveau: { level: 9, due: '2026-12-05', known: false },
        sansDue: { level: 2, known: false },
        dueFausse: { level: 2, due: '2026-13-45', known: false },
        dueTexte: { level: 2, due: 'demain', known: false },
        nul: null,
      },
    };
    expect(Object.keys(repair(raw).items)).toEqual(['ok']);
  });

  it('ramène known à false sous le niveau 5', () => {
    const raw = {
      ...sample(),
      items: { x: { level: 2, due: '2026-12-05', known: true } },
    };
    expect(repair(raw).items.x).toEqual({ level: 2, due: '2026-12-05', known: false });
  });

  it('garde un niveau 5 avec known à false ou à true', () => {
    const raw = {
      ...sample(),
      items: {
        a: { level: 5, due: '2026-12-05', known: false },
        b: { level: 5, due: '2026-12-05', known: true },
      },
    };
    const p = repair(raw);
    expect(p.items.a.known).toBe(false);
    expect(p.items.b.known).toBe(true);
  });

  it('retire un niveau qui n\'est pas un entier', () => {
    const raw = { ...sample(), items: { x: { level: 2.5, due: '2026-12-05', known: false } } };
    expect(repair(raw).items).toEqual({});
  });

  it('remet les réglages par défaut si absents ou inconnus', () => {
    const { settings: _s, ...sansReglages } = sample();
    expect(repair(sansReglages).settings).toEqual(emptyProgress().settings);
    const inconnu = { ...sample(), settings: { textSize: 'enorme', slowVoice: 'oui', speakCards: false } };
    expect(repair(inconnu).settings).toEqual({
      textSize: 'grand',
      slowVoice: false,
      speakCards: false,
      theme: 'jour',
    });
  });

  it('met le thème du jour quand il manque ou est inconnu, et garde la nuit', () => {
    const sans = { ...sample(), settings: { textSize: 'grand', slowVoice: false, speakCards: true } };
    expect(repair(sans).settings.theme).toBe('jour');
    const inconnu = { ...sample(), settings: { ...sample().settings, theme: 'x' } };
    expect(repair(inconnu).settings.theme).toBe('jour');
    const nuit = { ...sample(), settings: { ...sample().settings, theme: 'nuit' } };
    expect(repair(nuit).settings.theme).toBe('nuit');
  });

  it('dédoublonne les leçons et les jours', () => {
    const raw = {
      ...sample(),
      lessonsDone: ['l1', 'l1', 'l2', 3],
      daysVisited: ['2026-12-01', '2026-12-01', '2026-12-02'],
    };
    const p = repair(raw);
    expect(p.lessonsDone).toEqual(['l1', 'l2']);
    expect(p.daysVisited).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('retire les jours invalides et vide lastDailyDone si invalide', () => {
    const raw = { ...sample(), daysVisited: ['2026-12-01', 'hier', '2026-02-30', 5], lastDailyDone: 'hier' };
    const p = repair(raw);
    expect(p.daysVisited).toEqual(['2026-12-01']);
    expect(p.lastDailyDone).toBeNull();
  });

  it('accepte une sauvegarde d’avant les nouveaux exercices, sans les deux nouveaux champs', () => {
    const { seenIntros: _i, dialoguesDone: _d, ...old } = sample();
    const p = repair(old);
    expect(p.seenIntros).toEqual([]);
    expect(p.dialoguesDone).toEqual([]);
    expect({ ...p, seenIntros: sample().seenIntros, dialoguesDone: sample().dialoguesDone }).toEqual(sample());
  });

  it('écrans vus et conversations faites : seulement des textes, sans doublon', () => {
    const raw = { ...sample(), seenIntros: ['gap', 'gap', 3, null, 'spell'], dialoguesDone: 'x' };
    const p = repair(raw);
    expect(p.seenIntros).toEqual(['gap', 'spell']);
    expect(p.dialoguesDone).toEqual([]);
    expect(repair({ ...sample(), dialoguesDone: ['a', 'b', 'a', {}] }).dialoguesDone).toEqual(['a', 'b']);
  });

  it('ne plante pas sur des champs de mauvais type', () => {
    const p = repair({
      items: 'x',
      lessonsDone: 7,
      daysVisited: {},
      lastDailyDone: 3,
      settings: 'x',
      seenIntros: 1,
      dialoguesDone: {},
    });
    expect(p).toEqual(emptyProgress());
  });
});

describe('compteurs', () => {
  it('compte les éléments appris et les jours', () => {
    expect(learnedCount(sample())).toBe(2);
    expect(daysCount(sample())).toBe(2);
    expect(learnedCount(emptyProgress())).toBe(0);
  });
});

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
      a: { level: 2, due: '2026-12-03', known: false, misses: 3, last: 'gap' },
      b: { level: 5, due: '2027-01-01', known: true, misses: 0, last: null },
    },
    lessonsDone: ['l1', 'l2'],
    daysVisited: ['2026-12-01', '2026-12-02'],
    lastDailyDone: '2026-12-02',
    settings: { textSize: 'tres-grand', slowVoice: true, speakCards: false, theme: 'jour' },
    seenIntros: ['truefalse', 'match'],
    dialoguesDone: ['t1-d1'],
    scenesHeard: ['t1-s1'],
    skills: { ecoute: '1101', lecture: '', ecriture: '0', parole: '1'.repeat(40) },
    bestSkills: { ecoute: 4, lecture: 3, ecriture: 0, parole: 5 },
    recent: ['t1-l1-p1#0', 't1-s1#1'],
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
    expect(p.scenesHeard).toEqual([]);
    expect(p.skills).toEqual({ ecoute: '', lecture: '', ecriture: '', parole: '' });
    expect(p.bestSkills).toEqual({ ecoute: 0, lecture: 0, ecriture: 0, parole: 0 });
    expect(p.recent).toEqual([]);
  });
});

describe('le meilleur niveau de chaque compétence', () => {
  it('réparé : un entier de 0 à 5, sinon 0 ; jamais sous le niveau que donne l’historique ; toujours les quatre', () => {
    const raw = { ...sample(), bestSkills: { ecoute: 9, lecture: 2.5, ecriture: '3', autre: 4 } };
    // Écoute : 9 refusé, mais l'historique « 1101 » vaut le niveau 4 ; parole absente : l'historique vaut 5.
    expect(repair(raw).bestSkills).toEqual({ ecoute: 4, lecture: 0, ecriture: 0, parole: 5 });
    expect(repair({ ...sample(), bestSkills: 'x' }).bestSkills).toEqual({ ecoute: 4, lecture: 0, ecriture: 0, parole: 5 });
    expect(repair({ ...sample(), bestSkills: { ecoute: 5, lecture: 1, ecriture: 2, parole: 0 } }).bestSkills).toEqual({
      ecoute: 5,
      lecture: 1,
      ecriture: 2,
      parole: 5,
    });
  });
});

describe('les dernières phrases jouées', () => {
  it('réparées : des textes sans doublon, au plus 12, les plus récents gardés ; vide sinon', () => {
    expect(repair({}).recent).toEqual([]);
    expect(repair({ recent: 'x' }).recent).toEqual([]);
    expect(repair({ recent: ['a', 3, 'b', 'a', null] }).recent).toEqual(['a', 'b']);
    const many = Array.from({ length: 15 }, (_, i) => `p#${i}`);
    expect(repair({ recent: many }).recent).toEqual(many.slice(-12));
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
        ok: { level: 3, due: '2026-12-05', known: false, misses: 0, last: null },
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
    expect(repair(raw).items.x).toEqual({ level: 2, due: '2026-12-05', known: false, misses: 0, last: null });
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
      scenesHeard: 'x',
      skills: [],
    });
    expect(p).toEqual(emptyProgress());
  });

  it('erreurs en cours : un entier positif ou nul, sinon 0 ; dernier exercice : un type connu, sinon rien', () => {
    const at = (misses: unknown, last: unknown) =>
      repair({ ...sample(), items: { x: { level: 2, due: '2026-12-05', known: false, misses, last } } }).items.x;
    expect(at(4, 'build')).toEqual({ level: 2, due: '2026-12-05', known: false, misses: 4, last: 'build' });
    for (const misses of [-1, 1.5, '2', null, undefined, Number.NaN, Infinity]) expect(at(misses, 'gap').misses).toBe(0);
    for (const last of ['inconnu', 3, undefined, {}]) expect(at(1, last).last).toBeNull();
    for (const last of ['scene', 'hear', 'reply', 'speak', 'memory']) expect(at(1, last).last).toBe(last);
  });

  it('scènes écoutées : des textes sans doublon, complétées par la scène de chaque leçon faite', () => {
    const raw = { ...sample(), lessonsDone: ['t1-l1', 't1-l3', 'inconnue'], scenesHeard: ['x', 'x', 4, 't1-s1'] };
    expect(repair(raw).scenesHeard).toEqual(['x', 't1-s1', 't1-d1']);
    expect(repair({ ...sample(), lessonsDone: ['t1-l2'], scenesHeard: undefined }).scenesHeard).toEqual(['t1-s2']);
  });

  it('historiques de compétence : une suite de 1 et de 0 d’au plus 40, sinon vide ; toujours les quatre', () => {
    const raw = {
      ...sample(),
      skills: { ecoute: '10a1', lecture: '1'.repeat(41), ecriture: 7, autre: '11' },
    };
    expect(repair(raw).skills).toEqual({ ecoute: '', lecture: '', ecriture: '', parole: '' });
    const ok = { ...sample(), skills: { ecoute: '0'.repeat(40), lecture: '1', ecriture: '', parole: '010' } };
    expect(repair(ok).skills).toEqual(ok.skills);
  });
});

describe('les sauvegardes des trois versions d’essai', () => {
  /** Une sauvegarde de la première version d'essai : ni thème, ni écrans vus, ni conversations faites. */
  const v001 = {
    version: 1,
    items: {
      't1-l1-hello': { level: 3, due: '2026-11-20', known: false },
      't1-l1-goodbye': { level: 5, due: '2026-12-20', known: true },
      't1-l2-thank-you': { level: 1, due: '2026-11-15', known: false },
    },
    lessonsDone: ['t1-l1'],
    daysVisited: ['2026-11-10', '2026-11-12'],
    lastDailyDone: '2026-11-12',
    settings: { textSize: 'tres-grand', slowVoice: true, speakCards: false },
  };
  /** Les versions suivantes : thème, écrans vus et conversations faites en plus. */
  const v020 = {
    ...v001,
    lessonsDone: ['t1-l1', 't1-l2', 't1-l3'],
    settings: { textSize: 'normal', slowVoice: false, speakCards: true, theme: 'nuit' },
    seenIntros: ['truefalse', 'gap'],
    dialoguesDone: [],
  };
  const v021 = { ...v020, seenIntros: ['truefalse', 'gap', 'match', 'dialogue'], dialoguesDone: ['t1-d1'] };

  const fresh = (raw: typeof v001) =>
    Object.fromEntries(Object.entries(raw.items).map(([id, s]) => [id, { ...s, misses: 0, last: null }]));
  const noSkills = { ecoute: '', lecture: '', ecriture: '', parole: '' };
  const noBest = { ecoute: 0, lecture: 0, ecriture: 0, parole: 0 };

  it('version 0.0.1 : rien de perdu, le reste complété', () => {
    expect(repair(JSON.parse(JSON.stringify(v001)))).toEqual({
      ...v001,
      items: fresh(v001),
      settings: { ...v001.settings, theme: 'jour' },
      seenIntros: [],
      dialoguesDone: [],
      scenesHeard: ['t1-s1'],
      skills: noSkills,
      bestSkills: noBest,
      recent: [],
    });
  });

  it('versions 0.2.0 et 0.2.1 : rien de perdu, la scène de chaque leçon faite comptée comme écoutée', () => {
    for (const raw of [v020, v021]) {
      expect(repair(JSON.parse(JSON.stringify(raw)))).toEqual({
        ...raw,
        items: fresh(raw),
        scenesHeard: ['t1-s1', 't1-s2', 't1-d1'],
        skills: noSkills,
        bestSkills: noBest,
        recent: [],
      });
    }
  });

  it('une sauvegarde réparée se relit à l’identique', async () => {
    for (const raw of [v001, v020, v021]) {
      const once = repair(JSON.parse(JSON.stringify(raw)));
      const store = fakeStore();
      await saveProgress(store, once);
      expect(await loadProgress(store)).toEqual(once);
    }
  });
});

describe('compteurs', () => {
  it('compte les éléments appris et les jours', () => {
    expect(learnedCount(sample())).toBe(2);
    expect(daysCount(sample())).toBe(2);
    expect(learnedCount(emptyProgress())).toBe(0);
  });
});

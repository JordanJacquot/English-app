/// <reference types="node" />
// Après une bonne réponse, la séance passe seule à la carte suivante ; « Suivant » reste quand il faut le temps de
// lire (nouveau mot, réponse pas tout à fait juste, Dire pas compris, fin d'un jeu), au milieu de l'écran.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp, type App } from '../../src/ui/app';
import { emptyProgress, loadProgress, saveProgress, type Progress } from '../../src/core/progress';
import type { Card, CardType, SessionPlan } from '../../src/core/session';
import type { ItemState } from '../../src/core/srs';
import { findItem, tokens } from '../../src/content';
import type { Item } from '../../src/content/types';
import { gapAnswer, gapCard, spellCard, spellTarget } from '../../src/core/exercises';
import { AUTO_NEXT_MAX, AUTO_NEXT_MIN, AUTO_NEXT_TAP_GUARD } from '../../src/ui/screens/session';
import { fakeVoice, type FakeVoice } from '../helpers/fake-voice';
import { memoryStore, type MemoryStore } from '../helpers/memory-store';
import { seeded } from '../helpers/rng';
import { fr } from '../../src/ui/dom';
import { T } from '../../src/ui/texts';

const TODAY = '2026-12-01';
const now = () => new Date(2026, 11, 1, 10, 0, 0);

let root: HTMLElement;
let voice: FakeVoice;
let store: MemoryStore;

beforeEach(() => {
  document.documentElement.className = '';
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  voice = fakeVoice();
  store = memoryStore();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function item(id: string): Item {
  const found = findItem(id);
  if (!found) throw new Error(`élément inconnu : ${id}`);
  return found;
}

const HELLO = item('t1-l1-hello');
const GOODBYE = item('t1-l1-goodbye');
const FINE = item('t1-l1-fine');
const HOW = item('t1-l1-how-are-you');
const I_AM_FINE = item('t1-l1-i-am-fine');
const GOOD_NIGHT = item('t1-l1-good-night');

const dueState = (level: ItemState['level']): ItemState => ({ level, due: TODAY, known: false, misses: 0, last: null });

function learned(items: Item[], level: ItemState['level'] = 3): Progress {
  const p = emptyProgress();
  for (const it of items) p.items[it.id] = dueState(level);
  p.seenIntros = ['truefalse', 'gap', 'spell', 'match', 'memory'];
  return p;
}

function choiceCard(type: CardType, it: Item): Card {
  const others = [HELLO, GOODBYE, FINE, HOW].filter((o) => o.id !== it.id).slice(0, 2);
  if (type === 'translate') return { type, item: it, choices: [it.en, ...others.map((o) => o.en)] };
  return { type, item: it, choices: [it.fr, ...others.map((o) => o.fr)] };
}

/** Chaque carte notée : comment la créer, et comment y répondre juste ou pas. */
const SCORED: Record<string, { make: () => Card; answer: (right: boolean) => Promise<void> | void }> = {
  recognize: {
    make: () => choiceCard('recognize', HELLO),
    answer: (right) => choice(right ? fr(HELLO.fr) : fr(GOODBYE.fr)).click(),
  },
  listen: {
    make: () => choiceCard('listen', HELLO),
    answer: (right) => choice(right ? fr(HELLO.fr) : fr(GOODBYE.fr)).click(),
  },
  translate: {
    make: () => choiceCard('translate', HELLO),
    answer: (right) => {
      choice(right ? HELLO.en : GOODBYE.en).click();
      button(T.cards.validate).click();
    },
  },
  order: {
    make: () => ({ type: 'order', item: HOW, choices: [] }),
    answer: (right) => {
      const words = tokens(HOW);
      for (const w of right ? words : [...words].reverse()) {
        [...root.querySelectorAll<HTMLButtonElement>('.banque .mot')].find((b) => b.textContent === w)!.click();
      }
      button(T.cards.validate).click();
    },
  },
  truefalse: {
    make: () => ({ type: 'truefalse', item: HELLO, choices: [HELLO.fr] }),
    answer: (right) => button(right ? T.cards.saysTrue : T.cards.saysFalse).click(),
  },
  gap: {
    make: () => gapCard(I_AM_FINE, seeded(1))!,
    answer: (right) => {
      const c = gapCard(I_AM_FINE, seeded(1))!;
      const answer = gapAnswer(c).toLowerCase();
      choices()
        .find((b) => ((b.textContent ?? '').toLowerCase() === answer) === right)!
        .click();
    },
  },
  spell: {
    make: () => spellCard(GOOD_NIGHT, seeded(1)),
    answer: (right) => {
      const target = spellTarget(GOOD_NIGHT);
      const letters = right ? target : [target[1], target[0], ...target.slice(2)];
      for (const l of letters) {
        [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .lettre')]
          .find((b) => !b.disabled && (b.textContent ?? '').toLowerCase() === l)!
          .click();
      }
      button(T.cards.validate).click();
    },
  },
  speak: {
    make: () => ({ type: 'speak', item: HELLO, choices: [] }),
    answer: async (right) => {
      // Pas compris : deux essais, puis « Suivant ».
      for (let i = 0; i < (right ? 1 : 2); i++) {
        voice.heard.push(right ? [HELLO.en] : []);
        button(T.cards.mic).click();
        await vi.advanceTimersByTimeAsync(0);
        if (!right && i === 0) await vi.advanceTimersByTimeAsync(4_000);
      }
    },
  },
};

const TYPES = Object.keys(SCORED);

function plan(cards: Card[]): SessionPlan {
  return { kind: 'daily', scored: true, lessonId: null, cards };
}

/** Ouvre une séance avec l'horloge simulée. */
async function open(cards: Card[], p: Progress = learned([HELLO, GOODBYE, FINE, HOW, I_AM_FINE, GOOD_NIGHT])): Promise<App> {
  await saveProgress(store, p);
  const app = await startApp(root, { voice, store, rng: seeded(1), now });
  vi.useFakeTimers();
  app.go({ name: 'session', plan: plan(cards) });
  await vi.advanceTimersByTimeAsync(0);
  return app;
}

function buttons(): HTMLButtonElement[] {
  return [...root.querySelectorAll('button')];
}

function findButton(text: string): HTMLButtonElement | undefined {
  return buttons().find((b) => (b.textContent ?? '').trim() === text || b.getAttribute('aria-label') === text);
}

function button(text: string): HTMLButtonElement {
  const b = findButton(text);
  if (!b) throw new Error(`pas de bouton « ${text} » : ${buttons().map((x) => x.textContent).join(' | ')}`);
  return b;
}

function choices(): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-carte] .choix')];
}

function choice(text: string): HTMLButtonElement {
  const b = choices().find((x) => (x.textContent ?? '').trim() === text);
  if (!b) throw new Error(`pas de choix « ${text} »`);
  return b;
}

const shownType = (): string | undefined => root.querySelector<HTMLElement>('[data-carte]')?.dataset.carte;
/** Vrai quand la carte affichée est la seconde de la séance : reconnaître « Fine ». */
const onSecond = (): boolean => root.querySelector<HTMLElement>('[data-carte]')?.dataset.element === FINE.id;
const cardArea = (): HTMLElement => root.querySelector<HTMLElement>('[data-carte]')!;
const band = (): HTMLElement | null => root.querySelector<HTMLElement>('[data-carte] .bandeau');
const onDone = (): boolean => root.querySelector('.ecran.fin') !== null;
const onHome = (): boolean => root.querySelector('.ecran.accueil') !== null;

describe('après une bonne réponse, la séance passe seule à la suite', () => {
  it('les délais : au moins 1,1 seconde, au plus 4 secondes', () => {
    expect(AUTO_NEXT_MIN).toBe(1_100);
    expect(AUTO_NEXT_MAX).toBe(4_000);
  });

  it.each(TYPES)('%s juste : le bravo sans « Suivant », la carte suivante au bout de 1,1 seconde', async (type) => {
    const { make, answer } = SCORED[type];
    await open([make(), choiceCard('recognize', FINE)]);
    expect(shownType()).toBe(type);
    await answer(true);
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    expect(band()!.closest('[aria-live="polite"]')).not.toBeNull();
    expect(findButton(T.cards.next)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MIN - 1);
    expect(shownType()).toBe(type);
    expect(onSecond()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(onSecond()).toBe(true);
  });

  it.each(TYPES.filter((t) => t !== 'speak'))(
    '%s pas tout à fait : « Suivant », et rien ne bouge tout seul',
    async (type) => {
      const { make, answer } = SCORED[type];
      await open([make(), choiceCard('recognize', FINE)]);
      await answer(false);
      expect(band()!.classList.contains('etat-faux')).toBe(true);
      const next = button(T.cards.next);
      expect(band()!.contains(next)).toBe(true);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(shownType()).toBe(type);
      expect(onSecond()).toBe(false);
      next.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(onSecond()).toBe(true);
    },
  );

  it('dire pas compris après deux essais : « Suivant », et rien ne bouge tout seul', async () => {
    await open([SCORED.speak.make(), choiceCard('recognize', FINE)]);
    await SCORED.speak.answer(false);
    expect(root.textContent).toContain(T.cards.spokeAlmost);
    const next = button(T.cards.next);
    expect(band()!.contains(next)).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(shownType()).toBe('speak');
    next.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(onSecond()).toBe(true);
  });

  it('mot manquant juste : la séance attend la fin de la phrase dite (2 secondes)', async () => {
    const c = SCORED.gap.make();
    await open([c, choiceCard('recognize', FINE)]);
    voice.speak = (text, { slow }) => {
      voice.calls.push({ method: 'speak', text, slow });
      return new Promise<void>((r) => setTimeout(r, 2_000));
    };
    await SCORED.gap.answer(true);
    expect(voice.spoken()).toEqual([I_AM_FINE.en]);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(shownType()).toBe('gap');
    await vi.advanceTimersByTimeAsync(1);
    expect(onSecond()).toBe(true);
  });

  it('mot manquant juste, voix qui ne dit jamais avoir fini : la suite au bout de 4 secondes', async () => {
    await open([SCORED.gap.make(), choiceCard('recognize', FINE)]);
    voice.speak = () => new Promise<void>(() => {});
    await SCORED.gap.answer(true);
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MAX - 1);
    expect(shownType()).toBe('gap');
    await vi.advanceTimersByTimeAsync(1);
    expect(onSecond()).toBe(true);
  });

  it('une phrase dite plus vite que 1,1 seconde : la suite attend quand même 1,1 seconde', async () => {
    await open([SCORED.gap.make(), choiceCard('recognize', FINE)]);
    voice.speak = () => new Promise<void>((r) => setTimeout(r, 300));
    await SCORED.gap.answer(true);
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MIN - 1);
    expect(shownType()).toBe('gap');
    await vi.advanceTimersByTimeAsync(1);
    expect(onSecond()).toBe(true);
  });

  it('la dernière carte juste : la fin de séance arrive seule', async () => {
    await open([choiceCard('recognize', HELLO)]);
    choice(fr(HELLO.fr)).click();
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MIN);
    expect(onDone()).toBe(true);
    expect((await loadProgress(store)).lastDailyDone).toBe(TODAY);
  });
});

describe('un appui pendant l’attente', () => {
  it('les 400 premières millisecondes, un appui ne fait rien ; ensuite il passe tout de suite, une seule fois', async () => {
    expect(AUTO_NEXT_TAP_GUARD).toBe(400);
    await open([choiceCard('recognize', HELLO), { type: 'discover', item: GOODBYE, choices: [] }, choiceCard('recognize', FINE)]);
    choice(fr(HELLO.fr)).click();
    const area = cardArea();
    // Double appui par habitude : le second appui, tout de suite, puis à 200 ms, ne saute pas le bravo.
    area.click();
    await vi.advanceTimersByTimeAsync(200);
    area.click();
    expect(shownType()).toBe('recognize');
    expect(band()!.classList.contains('etat-juste')).toBe(true);
    await vi.advanceTimersByTimeAsync(300);
    area.click();
    expect(shownType()).toBe('discover');
    // Un autre appui sur l'ancienne carte, puis la minuterie : rien ne bouge plus.
    area.click();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(shownType()).toBe('discover');
    expect(root.querySelector<HTMLElement>('[data-carte]')!.dataset.element).toBe(GOODBYE.id);
  });

  it('un double appui sur « Valider » ne saute pas le bravo', async () => {
    await open([SCORED.translate.make(), choiceCard('recognize', FINE)]);
    choice(HELLO.en).click();
    const validate = button(T.cards.validate);
    validate.click();
    validate.click();
    cardArea().click();
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MIN - 1);
    expect(shownType()).toBe('translate');
    await vi.advanceTimersByTimeAsync(1);
    expect(onSecond()).toBe(true);
  });

  it('un appui sur un mot du bandeau compte aussi', async () => {
    await open([choiceCard('recognize', HELLO), choiceCard('recognize', FINE)]);
    choice(fr(HELLO.fr)).click();
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_TAP_GUARD);
    band()!.querySelector('span')!.click();
    expect(onSecond()).toBe(true);
  });

  it('dire compris : l’appui sur le micro ne fait pas passer, un appui ensuite si', async () => {
    await open([SCORED.speak.make(), choiceCard('recognize', FINE)]);
    await SCORED.speak.answer(true);
    expect(shownType()).toBe('speak');
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_TAP_GUARD);
    cardArea().click();
    expect(onSecond()).toBe(true);
  });

  it('un appui sur un bouton de la carte fait ce que fait le bouton, sans passer à la suite', async () => {
    await open([SCORED.speak.make(), choiceCard('recognize', FINE)]);
    await SCORED.speak.answer(true);
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_TAP_GUARD);
    button(T.session.cantSpeak).click();
    expect(shownType()).toBe('speak');
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MAX);
    expect(onSecond()).toBe(true);
  });

  it.each([
    ['Écouter', T.cards.listen],
    ['Écouter lentement', T.cards.slow],
  ])('épeler juste : « %s » pendant l’attente redit le mot, l’attente repart après la voix', async (_, label) => {
    await open([SCORED.spell.make(), choiceCard('recognize', FINE)]);
    await SCORED.spell.answer(true);
    await vi.advanceTimersByTimeAsync(500);
    voice.calls = [];
    voice.speak = (text, { slow }) => {
      voice.calls.push({ method: 'speak', text, slow });
      return new Promise<void>((r) => setTimeout(r, 2_000));
    };
    button(label).click();
    expect(voice.spoken()).toEqual([GOOD_NIGHT.en]);
    // La première attente (1,1 s après la réponse) ne coupe pas la voix demandée.
    await vi.advanceTimersByTimeAsync(2_000 - 1);
    expect(shownType()).toBe('spell');
    expect(voice.calls.some((c) => c.method === 'stop')).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(onSecond()).toBe(true);
  });

  it('mot manquant juste : « Écouter » pendant l’attente, voix qui ne finit jamais : la suite 4 secondes après cet appui', async () => {
    await open([SCORED.gap.make(), choiceCard('recognize', FINE)]);
    await SCORED.gap.answer(true);
    await vi.advanceTimersByTimeAsync(1_000);
    voice.speak = (text, { slow }) => {
      voice.calls.push({ method: 'speak', text, slow });
      return new Promise<void>(() => {});
    };
    voice.calls = [];
    button(T.cards.listen).click();
    expect(voice.spoken()).toEqual([I_AM_FINE.en]);
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MAX - 1);
    expect(shownType()).toBe('gap');
    await vi.advanceTimersByTimeAsync(1);
    expect(onSecond()).toBe(true);
  });

  it('« Écouter » pendant l’attente, voix rapide : la suite au moins 1,1 seconde après cet appui', async () => {
    await open([SCORED.gap.make(), choiceCard('recognize', FINE)]);
    await SCORED.gap.answer(true);
    await vi.advanceTimersByTimeAsync(1_000);
    button(T.cards.listen).click();
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MIN - 1);
    expect(shownType()).toBe('gap');
    await vi.advanceTimersByTimeAsync(1);
    expect(onSecond()).toBe(true);
  });
});

describe('quitter pendant l’attente', () => {
  it.each(['croix', 'retour'] as const)(
    '%s : accueil, rien ne passe ensuite, enregistrement partiel comme avant',
    async (way) => {
      const base = learned([HELLO, FINE], 2);
      const app = await open([choiceCard('recognize', HELLO), choiceCard('recognize', FINE)], base);
      choice(fr(HELLO.fr)).click();
      await vi.advanceTimersByTimeAsync(500);
      if (way === 'croix') button(T.session.close).click();
      else app.back();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(onHome()).toBe(true);
      expect(root.querySelector('[data-carte]')).toBeNull();
      const saved = await loadProgress(store);
      expect(saved.lastDailyDone).not.toBe(TODAY);
      expect(saved.items[HELLO.id].level).toBe(3);
      expect(saved.items[FINE.id]).toEqual(dueState(2));
    },
  );

  it.each(['croix', 'retour'] as const)('%s sur la dernière carte répondue : la séance est finie', async (way) => {
    const app = await open([choiceCard('recognize', HELLO)], learned([HELLO], 2));
    choice(fr(HELLO.fr)).click();
    if (way === 'croix') button(T.session.close).click();
    else app.back();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(onDone()).toBe(true);
    const saved = await loadProgress(store);
    expect(saved.lastDailyDone).toBe(TODAY);
    expect(saved.items[HELLO.id].level).toBe(3);
  });
});

describe('« Suivant » reste là où il faut le temps de lire', () => {
  it('découvrir : « Suivant », et rien ne bouge tout seul', async () => {
    await open([{ type: 'discover', item: HELLO, choices: [] }, choiceCard('recognize', FINE)], emptyProgress());
    expect(findButton(T.cards.next)).toBeDefined();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(shownType()).toBe('discover');
  });
});

describe('dessin : « Suivant » au milieu, une marge sûre en bas', () => {
  const css = readFileSync(join(process.cwd(), 'src', 'ui', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  /** Le contenu de chaque règle dont la liste de sélecteurs contient `sel` tel quel. */
  const rules = (sel: string): string[] =>
    [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter((m) => m[1].split(',').some((s) => s.trim() === sel))
      .map((m) => m[2]);

  it('le retour, la fin de séance, la fin d’une conversation et « J’ai compris » ne sont plus poussés en bas', () => {
    for (const sel of ['.retour', '.fin-boutons', '.conversation-fin', '.intro-bas', '.bandeau']) {
      for (const r of rules(sel)) expect(r, sel).not.toMatch(/margin-top:\s*auto/);
    }
    expect(rules('.retour')).not.toHaveLength(0);
  });

  it('séance, fin de séance et conversation : 96 px au moins sous le dernier bouton', () => {
    for (const sel of ['.ecran.seance', '.ecran.fin', '.ecran.conversation']) {
      expect(rules(sel).join('\n'), sel).toMatch(/padding-bottom:\s*calc\(env\(safe-area-inset-bottom\) \+ 96px\)/);
    }
  });

  it('la barre d’onglets garde 12 px au moins au-dessus des boutons du téléphone', () => {
    expect(rules('.onglets').join('\n')).toMatch(
      /padding:\s*6px calc\(4px \+ env\(safe-area-inset-right\)\) calc\(12px \+ env\(safe-area-inset-bottom\)\)/,
    );
  });

  it('Relier en largeur : le bravo et « Suivant » au milieu de la hauteur', () => {
    expect(rules('.seance-relier .retour').join('\n')).toMatch(/margin-block:\s*auto/);
  });

  it('Relier en largeur : ses marges resserrées l’emportent sur la marge sûre par la priorité, pas par l’ordre', () => {
    // Trois classes contre deux : la règle de Relier gagne où qu'elle soit écrite.
    expect(rules('.ecran.seance.seance-relier').join('\n')).toMatch(/padding:/);
    expect(rules('.seance.seance-relier')).toHaveLength(0);
    const relier = rules('.ecran.seance.seance-relier').join('\n');
    expect(relier).not.toMatch(/96px/);
  });

  it('le commentaire du corps de carte ne promet pas qu’un appui n’importe où fait passer', () => {
    const raw = readFileSync(join(process.cwd(), 'src', 'ui', 'styles.css'), 'utf8');
    expect(raw).not.toMatch(/appui\s+n'importe\s+où/);
  });
});

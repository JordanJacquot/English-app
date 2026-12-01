import { describe, expect, it } from 'vitest';
import { THEMES, allLessons } from '../../src/content/index';
import { DIALOGUES, dialoguesAfter, findDialogue } from '../../src/content/dialogues/index';
import type { Dialogue, DialogueTurn } from '../../src/content/dialogues/types';

const norm = (text: string): string => text.trim().toLowerCase();
const words = (text: string): number => text.split(' ').length;
const lastMark = (text: string): string => {
  const last = text.at(-1) ?? '';
  return '.?!'.includes(last) ? last : '';
};

/** Toutes les phrases anglaises d'un tour : la réplique, et ses deux mauvaises s'il y en a. */
const englishOf = (turn: DialogueTurn): string[] => [turn.en, ...(turn.wrong ?? [])];

/** Tous les textes d'une conversation. */
const textsOf = (dialogue: Dialogue): string[] => [
  dialogue.id,
  dialogue.themeId,
  dialogue.afterLesson,
  dialogue.title,
  dialogue.place,
  ...dialogue.turns.flatMap((turn) => [...englishOf(turn), turn.fr]),
];

describe('les petites conversations', () => {
  it('il y en a douze, deux par thème, dans l\'ordre du programme', () => {
    const expected = THEMES.flatMap((theme) => [`${theme.id}-d1`, `${theme.id}-d2`]);
    expect(DIALOGUES.map((dialogue) => dialogue.id)).toEqual(expected);
    expect(expected).toHaveLength(12);
  });

  it('les identifiants sont uniques', () => {
    const ids = DIALOGUES.map((dialogue) => dialogue.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('le thème et la leçon concordent : leçon 3 pour d1, leçon 5 pour d2', () => {
    const lessonIds = new Set(allLessons().map((lesson) => lesson.id));
    for (const dialogue of DIALOGUES) {
      const [themeId, number] = dialogue.id.split('-');
      expect(dialogue.themeId, dialogue.id).toBe(themeId);
      expect(dialogue.afterLesson, dialogue.id).toBe(`${themeId}-${number === 'd1' ? 'l3' : 'l5'}`);
      expect(lessonIds.has(dialogue.afterLesson), dialogue.id).toBe(true);
    }
  });

  it('4 à 6 répliques, qui commencent par l\'autre personne et alternent', () => {
    for (const dialogue of DIALOGUES) {
      expect(dialogue.turns.length, dialogue.id).toBeGreaterThanOrEqual(4);
      expect(dialogue.turns.length, dialogue.id).toBeLessThanOrEqual(6);
      dialogue.turns.forEach((turn, index) => {
        expect(turn.who, `${dialogue.id} réplique ${index + 1}`).toBe(index % 2 === 0 ? 'other' : 'you');
      });
    }
  });

  it('les mauvaises répliques sont là seulement, et toujours, sur un tour de l\'apprenant', () => {
    for (const dialogue of DIALOGUES) {
      for (const turn of dialogue.turns) {
        if (turn.who === 'you') expect(turn.wrong, `${dialogue.id} : ${turn.en}`).toHaveLength(2);
        else expect(turn.wrong, `${dialogue.id} : ${turn.en}`).toBeUndefined();
      }
    }
  });

  it('chaque tour de l\'apprenant propose trois répliques distinctes', () => {
    for (const dialogue of DIALOGUES) {
      for (const turn of dialogue.turns.filter((t) => t.who === 'you')) {
        expect(new Set(englishOf(turn).map(norm)).size, `${dialogue.id} : ${turn.en}`).toBe(3);
      }
    }
  });

  it('aucune phrase anglaise de plus de 9 mots', () => {
    for (const dialogue of DIALOGUES) {
      for (const text of dialogue.turns.flatMap(englishOf)) {
        expect(words(text), `${dialogue.id} : ${text}`).toBeLessThanOrEqual(9);
      }
    }
  });

  it('tous les champs sont remplis, sans espace au début ni à la fin, ni double espace', () => {
    for (const dialogue of DIALOGUES) {
      for (const text of textsOf(dialogue)) {
        expect(text, dialogue.id).not.toBe('');
        expect(text, dialogue.id).toBe(text.trim());
        expect(text, dialogue.id).not.toContain('  ');
      }
    }
  });

  it('aucun texte ne contient de tiret long', () => {
    for (const dialogue of DIALOGUES) {
      for (const text of textsOf(dialogue)) {
        expect(text, dialogue.id).not.toMatch(/[\u2013\u2014]/);
      }
    }
  });

  it('le français finit comme l\'anglais, avec une espace avant ? et !', () => {
    for (const dialogue of DIALOGUES) {
      for (const turn of dialogue.turns) {
        expect(lastMark(turn.fr), `${dialogue.id} : ${turn.fr}`).toBe(lastMark(turn.en));
        expect(turn.fr, `${dialogue.id} : ${turn.fr}`).not.toMatch(/[^ \u00a0][?!]/);
      }
    }
  });
});

describe('recherche des conversations', () => {
  it('dialoguesAfter rend les conversations ouvertes par une leçon', () => {
    expect(dialoguesAfter('t1-l3').map((dialogue) => dialogue.id)).toEqual(['t1-d1']);
    expect(dialoguesAfter('t4-l5').map((dialogue) => dialogue.id)).toEqual(['t4-d2']);
    expect(dialoguesAfter('t1-l1')).toEqual([]);
    expect(dialoguesAfter('inconnue')).toEqual([]);
  });

  it('findDialogue retrouve une conversation, ou rend undefined', () => {
    for (const dialogue of DIALOGUES) expect(findDialogue(dialogue.id)).toBe(dialogue);
    expect(findDialogue('t9-d9')).toBeUndefined();
  });
});

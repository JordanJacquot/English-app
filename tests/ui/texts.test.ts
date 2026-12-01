import { describe, expect, it } from 'vitest';
import { T } from '../../src/ui/texts';
import { fr } from '../../src/ui/dom';

/** Tous les textes de T, avec leur chemin, en parcourant objets, tableaux et fonctions d'exemple. */
function allTexts(value: unknown, path: string): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    // Les textes qui dépendent d'un nombre : on essaie 0, 1, 2 et 42.
    return [0, 1, 2, 42].flatMap((n) => allTexts((value as (n: number) => unknown)(n), `${path}(${n})`));
  }
  if (Array.isArray(value)) return value.flatMap((v, i) => allTexts(v, `${path}[${i}]`));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([k, v]) => allTexts(v, `${path}.${k}`));
  }
  return [];
}

describe('textes', () => {
  const texts = allTexts(T, 'T');

  it('trouve bien des textes', () => {
    expect(texts.length).toBeGreaterThan(20);
  });

  it("aucun texte ne contient de tiret long (U+2013 ou U+2014)", () => {
    const dashes = [String.fromCharCode(0x2013), String.fromCharCode(0x2014)];
    const bad = texts.filter(([, s]) => dashes.some((d) => s.includes(d))).map(([p]) => p);
    expect(bad).toEqual([]);
  });

  it('aucun texte vide', () => {
    const empty = texts.filter(([, s]) => s.trim() === '').map(([p]) => p);
    expect(empty).toEqual([]);
  });

  it('aucune espace normale devant « ! », « ? » ou « : » (une espace insécable à la place)', () => {
    const bad = texts.filter(([, s]) => / [!?:]/.test(s)).map(([p]) => p);
    expect(bad).toEqual([]);
    expect(T.home.hello).toBe('Bonjour !');
  });

  it('entre guillemets français, des espaces insécables (le guillemet ne passe jamais seul à la ligne)', () => {
    const bad = texts
      .filter(([, s]) => /«(?! )|(?<! )»/.test(s))
      .map(([p, s]) => `${p} : ${s}`);
    expect(bad).toEqual([]);
    expect(T.intro.games.truefalse.text).toContain('« Vrai »');
    expect(T.intro.games.truefalse.text).toContain('« Faux »');
    expect(T.progress.listenTo('Hello')).toBe('Écouter « Hello »');
  });

  it('fr() colle « ? », « ! », « : » et « ; » au mot précédent par une espace insécable', () => {
    expect(fr('Comment ça va ?')).toBe('Comment ça va ?');
    expect(fr('Oui ! Non : peut-être ; bien')).toBe('Oui ! Non : peut-être ; bien');
    expect(fr('Bonjour')).toBe('Bonjour');
  });

  it("au moins 5 encouragements pour une bonne réponse et pour la fin d'une séance", () => {
    expect(T.session.right.length).toBeGreaterThanOrEqual(5);
    expect(T.done.cheers.length).toBeGreaterThanOrEqual(5);
    expect(new Set(T.session.right).size).toBe(T.session.right.length);
    expect(new Set(T.done.cheers).size).toBe(T.done.cheers.length);
  });

  it('compteurs au singulier pour 1, au pluriel sinon', () => {
    expect(T.home.learned(1)).toBe('Tu as appris 1 mot');
    expect(T.home.learned(42)).toBe('Tu as appris 42 mots');
    expect(T.home.learnedLabel(1)).toBe('mot appris');
    expect(T.home.learnedLabel(42)).toBe('mots appris');
    expect(T.home.daysLabel(1)).toBe('jour de présence');
    expect(T.home.daysLabel(6)).toBe('jours de présence');
    expect(T.home.fresh(1)).toBe('1 nouveau mot');
    expect(T.home.fresh(4)).toBe('4 nouveaux mots');
    expect(T.home.toReview(1)).toBe('1 mot à revoir');
    expect(T.home.toReview(8)).toBe('8 mots à revoir');
    expect(T.home.lessonOf(3, 30)).toBe('Leçon 3 sur 30');
    expect(T.done.discovered(1)).toBe('mot découvert');
    expect(T.done.discovered(5)).toBe('mots découverts');
    expect(T.progress.goodLabel(1)).toBe('bien retenu');
    expect(T.progress.goodLabel(3)).toBe('bien retenus');
    expect(T.progress.scenes(1, 30)).toBe('1 situation jouée sur 30');
    expect(T.progress.scenes(4, 30)).toBe('4 situations jouées sur 30');
    expect(T.progress.visits(1)).toBe('Tu es venue 1 jour ce mois-ci');
    expect(T.progress.visits(12)).toBe('Tu es venue 12 jours ce mois-ci');
    expect(T.progress.showAll(1)).toBe('Voir tous mes mots (1)');
  });

  it('aucun émoji ni pictogramme dans les textes (leur dessin change selon le téléphone)', () => {
    // Flèches, symboles divers, pictogrammes techniques, formes, symboles et dingbats, flèches et symboles
    // supplémentaires, variantes de présentation, puis tous les plans des émoji.
    const ranges: [number, number][] = [
      [0x2190, 0x21ff],
      [0x2300, 0x23ff],
      [0x25a0, 0x27bf],
      [0x2900, 0x297f],
      [0x2b00, 0x2bff],
      [0xfe0e, 0xfe0f],
      [0x1f000, 0x1faff],
    ];
    const isPicto = (ch: string): boolean => {
      const cp = ch.codePointAt(0)!;
      return ranges.some(([lo, hi]) => cp >= lo && cp <= hi) || /\p{Extended_Pictographic}/u.test(ch);
    };
    const bad = texts.filter(([, s]) => [...s].some(isPicto)).map(([p, s]) => `${p} : ${s}`);
    expect(bad).toEqual([]);
  });
});

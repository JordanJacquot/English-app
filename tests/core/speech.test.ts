import { describe, expect, it } from 'vitest';
import { matchesSpoken, normalize } from '../../src/core/speech';

describe('normalize', () => {
  it('met en minuscules, unifie les apostrophes, retire la ponctuation', () => {
    expect(normalize("  Hello,   World!  ")).toBe('hello world');
    expect(normalize('I don’t know')).toBe("i don't know");
    expect(normalize('I don`t know.')).toBe("i don't know");
  });
});

describe('matchesSpoken', () => {
  it('accepte une phrase identique malgré la ponctuation', () => {
    expect(matchesSpoken('Thank you!', ['thank you'])).toBe(true);
  });
  it('accepte les apostrophes typographiques', () => {
    expect(matchesSpoken("I don't know", ['i don’t know'])).toBe(true);
  });
  it('compte les chiffres comme leur mot', () => {
    expect(matchesSpoken('Two coffees, please', ['2 coffees please'])).toBe(true);
    expect(matchesSpoken('Twelve', ['12'])).toBe(true);
  });
  it('accepte si la proposition contient l attendu', () => {
    expect(matchesSpoken('Hello', ['well hello there'])).toBe(true);
  });
  it('accepte 80 % des mots pour 3 mots ou plus, ordre ignoré', () => {
    expect(matchesSpoken('I would like a coffee please', ['i would like coffee please'])).toBe(true);
    expect(matchesSpoken('I would like a coffee', ['coffee i would like'])).toBe(true);
  });
  it('refuse sous 80 % ou pour 2 mots', () => {
    expect(matchesSpoken('Good morning', ['good evening'])).toBe(false);
    expect(matchesSpoken('I would like a coffee', ['i would like'])).toBe(false);
  });
  it('refuse sans proposition', () => {
    expect(matchesSpoken('Hello', [])).toBe(false);
  });
  it('prend la meilleure des propositions', () => {
    expect(matchesSpoken('Good morning', ['good evening', 'good morning'])).toBe(true);
  });

  it('développe les contractions des deux côtés', () => {
    expect(matchesSpoken('I am lost.', ["i'm lost"])).toBe(true);
    expect(matchesSpoken("I'm lost", ['i am lost'])).toBe(true);
    expect(matchesSpoken("I don't understand.", ['i do not understand'])).toBe(true);
    expect(matchesSpoken('I would like a coffee.', ["i'd like a coffee"])).toBe(true);
    expect(matchesSpoken("I can't swim", ['i can not swim'])).toBe(true);
  });
  it('traite les heures et ok', () => {
    expect(matchesSpoken("It is three o'clock.", ["it's 3:00"])).toBe(true);
    expect(matchesSpoken("It is three o'clock.", ["it's 3 o'clock"])).toBe(true);
    expect(matchesSpoken('OK', ['okay'])).toBe(true);
  });
  it('retire les apostrophes de bord sans casser les autres', () => {
    expect(matchesSpoken('Hello', ["'hello'"])).toBe(true);
    expect(normalize("'hello' o'clock don't")).toBe("hello o'clock don't");
  });
  it('reste faux quand il le faut', () => {
    expect(matchesSpoken('I am lost.', ['i am here'])).toBe(false);
    expect(matchesSpoken('Good morning', ['good evening'])).toBe(false);
    expect(matchesSpoken('Hello', [])).toBe(false);
  });
});

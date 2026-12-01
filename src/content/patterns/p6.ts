import type { Pattern } from './types';

// Phrases modèles du thème 6 « Discuter ».

export const p6: Pattern[] = [
  {
    id: 't6-l1-p1',
    lessonId: 't6-l1',
    en: 'This is {x}.',
    fr: 'Voici {x}.',
    fillers: [
      { en: 'my mother', fr: 'ma mère' },
      { en: 'my father', fr: 'mon père' },
      { en: 'my daughter', fr: 'ma fille' },
      { en: 'my wife', fr: 'ma femme' },
      { en: 'my husband', fr: 'mon mari' },
    ],
  },
  {
    id: 't6-l1-p2',
    lessonId: 't6-l1',
    en: 'I have {x}.',
    fr: "J'ai {x}.",
    fillers: [
      { en: 'a daughter', fr: 'une fille' },
      { en: 'three children', fr: 'trois enfants' },
      { en: 'a French friend', fr: 'un ami français' },
    ],
  },
  {
    id: 't6-l2-p1',
    lessonId: 't6-l2',
    en: 'It is cold {x}.',
    fr: 'Il fait froid {x}.',
    fillers: [
      { en: 'today', fr: "aujourd'hui" },
      { en: 'tonight', fr: 'ce soir' },
      { en: 'in France', fr: 'en France' },
    ],
  },
  {
    id: 't6-l2-p2',
    lessonId: 't6-l2',
    en: 'It is raining {x}.',
    fr: 'Il pleut {x}.',
    fillers: [
      { en: 'a little', fr: 'un peu' },
      { en: 'now', fr: 'maintenant' },
      { en: 'again', fr: 'à nouveau' },
    ],
  },
  {
    id: 't6-l3-p1',
    lessonId: 't6-l3',
    en: 'I like {x}.',
    fr: "J'aime {x}.",
    fillers: [
      { en: 'cats', fr: 'les chats' },
      { en: 'the rain', fr: 'la pluie' },
      { en: 'coffee', fr: 'le café' },
      { en: 'fish', fr: 'le poisson' },
    ],
  },
  {
    id: 't6-l3-p2',
    lessonId: 't6-l3',
    en: 'I love {x}, and you?',
    fr: "J'adore {x}, et toi ?",
    fillers: [
      { en: 'dogs', fr: 'les chiens' },
      { en: 'tea', fr: 'le thé' },
      { en: 'soup', fr: 'la soupe' },
      { en: 'France', fr: 'la France' },
    ],
  },
  {
    id: 't6-l4-p1',
    lessonId: 't6-l4',
    en: 'I love {x}.',
    fr: "J'adore {x}.",
    fillers: [
      { en: 'cooking', fr: 'la cuisine' },
      { en: 'reading', fr: 'la lecture' },
      { en: 'walking', fr: 'la marche' },
      { en: 'the garden', fr: 'le jardin' },
      { en: 'music', fr: 'la musique' },
    ],
  },
  {
    id: 't6-l4-p2',
    lessonId: 't6-l4',
    en: 'I like reading {x}.',
    fr: "J'aime lire {x}.",
    fillers: [
      { en: 'in the garden', fr: 'dans le jardin' },
      { en: 'in the evening', fr: 'le soir' },
      { en: 'in the morning', fr: 'le matin' },
      { en: 'in English', fr: 'en anglais' },
    ],
  },
  {
    id: 't6-l5-p1',
    lessonId: 't6-l5',
    en: 'Thank you for {x}.',
    fr: 'Merci pour {x}.',
    fillers: [
      { en: 'the message', fr: 'le message' },
      { en: 'the coffee', fr: 'le café' },
      { en: 'the music', fr: 'la musique' },
      { en: 'the photo', fr: 'la photo' },
    ],
  },
  {
    id: 't6-l5-p2',
    lessonId: 't6-l5',
    en: 'Call me {x}.',
    fr: 'Appelle-moi {x}.',
    fillers: [
      { en: 'tomorrow', fr: 'demain' },
      { en: 'tonight', fr: 'ce soir' },
      { en: 'at noon', fr: 'à midi' },
      { en: 'on Sunday', fr: 'dimanche' },
    ],
  },
];

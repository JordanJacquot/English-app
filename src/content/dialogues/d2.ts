import type { Dialogue } from './types';

// Petites conversations du thème 2 « Se présenter ».

export const d2: Dialogue[] = [
  {
    id: 't2-d1',
    themeId: 't2',
    afterLesson: 't2-l3',
    title: 'Faire connaissance',
    place: "À l'hôtel",
    turns: [
      {
        who: 'other',
        en: 'Hello! My name is Tom. What is your name?',
        fr: "Bonjour ! Je m'appelle Tom. Comment vous appelez-vous ?",
      },
      {
        who: 'you',
        en: 'Hello, my name is Marie.',
        fr: "Bonjour, je m'appelle Marie.",
        wrong: ['I am a little tired.', 'Thank you, goodbye, Tom.'],
      },
      {
        who: 'other',
        en: 'Nice to meet you, Marie. Where are you from?',
        fr: "Enchanté, Marie. D'où venez-vous ?",
      },
      {
        who: 'you',
        en: 'I am from France. And you?',
        fr: 'Je viens de France. Et vous ?',
        wrong: ['Very well, thank you. And you?', 'Yes, thank you very much.'],
      },
      {
        who: 'other',
        en: 'I am from London. How are you?',
        fr: 'Je viens de Londres. Comment allez-vous ?',
      },
      {
        who: 'you',
        en: 'Very well, thank you.',
        fr: 'Très bien, merci.',
        wrong: ['I live in France.', 'My name is Marie.'],
      },
    ],
  },
  {
    id: 't2-d2',
    themeId: 't2',
    afterLesson: 't2-l5',
    title: 'Parler de son travail',
    place: 'Sur un banc, dans un parc',
    turns: [
      {
        who: 'other',
        en: 'What do you do? Do you work?',
        fr: 'Que faites-vous dans la vie ? Vous travaillez ?',
      },
      {
        who: 'you',
        en: 'No, I am retired. And you?',
        fr: 'Non, je suis à la retraite. Et vous ?',
        wrong: ['I am from France. And you?', 'Very well, thank you. And you?'],
      },
      {
        who: 'other',
        en: 'I work in London. I am a teacher.',
        fr: 'Je travaille à Londres. Je suis professeur.',
      },
      {
        who: 'you',
        en: "Sorry, I don't understand. Please speak slowly.",
        fr: "Pardon, je ne comprends pas. Parlez lentement, s'il vous plaît.",
        wrong: ['Nice to meet you. This is my friend.', 'Thank you very much. Good night.'],
      },
      {
        who: 'other',
        en: 'Sorry! I work in London. I am a teacher.',
        fr: 'Pardon ! Je travaille à Londres. Je suis professeur.',
      },
      {
        who: 'you',
        en: 'OK, I understand. Thank you.',
        fr: "D'accord, je comprends. Merci.",
        wrong: ['Hello, nice to meet you.', 'No, thank you. Not really.'],
      },
    ],
  },
];

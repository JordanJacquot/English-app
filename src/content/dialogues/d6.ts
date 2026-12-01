import type { Dialogue } from './types';

// Petites conversations du thème 6 « Discuter ».

export const d6: Dialogue[] = [
  {
    id: 't6-d1',
    themeId: 't6',
    afterLesson: 't6-l3',
    title: 'Une amie et son mari',
    place: 'Dans la rue',
    turns: [
      { who: 'other', en: 'Hello, Marie! How are you?', fr: 'Bonjour, Marie ! Comment ça va ?' },
      {
        who: 'you',
        en: 'Very well, thank you. And you?',
        fr: 'Très bien, merci. Et toi ?',
        wrong: ['A table for two, please.', 'Where is the station, please?'],
      },
      { who: 'other', en: 'Very well. This is my husband, Paul.', fr: 'Très bien. Voici mon mari, Paul.' },
      {
        who: 'you',
        en: 'Nice to meet you, Paul.',
        fr: 'Enchanté, Paul.',
        wrong: ['I am a little tired.', 'It is on the left.'],
      },
      { who: 'other', en: 'It is sunny today. I love it!', fr: "Il y a du soleil aujourd'hui. J'adore ça !" },
      {
        who: 'you',
        en: "Me too. I don't like the cold.",
        fr: "Moi aussi. Je n'aime pas le froid.",
        wrong: ['I have a reservation for two.', 'My flight is late on Monday.'],
      },
    ],
  },
  {
    id: 't6-d2',
    themeId: 't6',
    afterLesson: 't6-l5',
    title: 'Se dire au revoir',
    place: 'Au café',
    turns: [
      {
        who: 'other',
        en: 'What do you like to do? I love cooking.',
        fr: "Qu'est-ce que tu aimes faire ? Moi, j'adore la cuisine.",
      },
      {
        who: 'you',
        en: 'I like reading and walking.',
        fr: "J'aime la lecture et la marche.",
        wrong: ['I would like a salad.', 'It is on the right.'],
      },
      { who: 'other', en: 'It is late. Call me, OK?', fr: "Il est tard. Appelle-moi, d'accord ?" },
      {
        who: 'you',
        en: 'Yes, tomorrow morning. Take care!',
        fr: 'Oui, demain matin. Prends soin de toi !',
        wrong: ['I am from France, and you?', 'Where is the pharmacy, please?'],
      },
      { who: 'other', en: 'Good night, Marie. See you soon!', fr: 'Bonne nuit, Marie. À bientôt !' },
      {
        who: 'you',
        en: 'Goodbye! See you soon!',
        fr: 'Au revoir ! À bientôt !',
        wrong: ['Hello! Nice to meet you.', 'Good morning! A coffee, please.'],
      },
    ],
  },
];

import type { Dialogue } from './types';

// Petites conversations du thème 3 : chiffres, jours et heure.

export const d3: Dialogue[] = [
  {
    id: 't3-d1',
    themeId: 't3',
    afterLesson: 't3-l3',
    title: 'Choisir un jour',
    place: 'Au téléphone',
    turns: [
      { who: 'other', en: 'Hello, Marie! Can we meet on Monday?', fr: 'Bonjour, Marie ! On peut se voir lundi ?' },
      {
        who: 'you',
        en: 'Sorry, not on Monday.',
        fr: 'Désolé, pas lundi.',
        wrong: ['Very well, thank you.', 'I live in France.'],
      },
      { who: 'other', en: 'OK. Friday or Saturday?', fr: "D'accord. Vendredi ou samedi ?" },
      {
        who: 'you',
        en: 'Saturday is fine.',
        fr: 'Samedi, ça me va.',
        wrong: ['It is ten euros.', 'My name is Marie.'],
      },
      { who: 'other', en: 'OK, Saturday! Goodbye, Marie!', fr: "D'accord, samedi ! Au revoir, Marie !" },
      {
        who: 'you',
        en: 'Thank you, goodbye.',
        fr: 'Merci, au revoir.',
        wrong: ['Hello, how are you?', 'Nice to meet you.'],
      },
    ],
  },
  {
    id: 't3-d2',
    themeId: 't3',
    afterLesson: 't3-l5',
    title: 'Fixer une heure pour demain',
    place: 'Au café, le soir',
    turns: [
      { who: 'other', en: 'Good evening, Marie! How are you?', fr: 'Bonsoir, Marie ! Comment ça va ?' },
      {
        who: 'you',
        en: 'I am a little tired. What time is it?',
        fr: 'Je suis un peu fatigué. Quelle heure est-il ?',
        wrong: ['I am from France. Where are you from?', 'Nice to meet you. What is your name?'],
      },
      { who: 'other', en: "It is ten o'clock. It is late!", fr: 'Il est dix heures. Il est tard !' },
      {
        who: 'you',
        en: 'Yes. Can we meet tomorrow?',
        fr: 'Oui. On peut se voir demain ?',
        wrong: ['Good morning. Today is Monday.', 'Yes. It is ten euros.'],
      },
      { who: 'other', en: 'OK! Tomorrow at noon?', fr: "D'accord ! Demain à midi ?" },
      {
        who: 'you',
        en: 'Yes, at noon. Good night!',
        fr: 'Oui, à midi. Bonne nuit !',
        wrong: ['Good morning! What time is it?', 'Hello! Nice to meet you.'],
      },
    ],
  },
];

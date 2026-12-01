import type { Dialogue } from './types';

// Thème 1, Premiers mots : saluer et remercier le soir, puis demander qu'on parle lentement.
export const d1: Dialogue[] = [
  {
    id: 't1-d1',
    themeId: 't1',
    afterLesson: 't1-l3',
    title: "Bonsoir à l'hôtel",
    place: "À l'accueil de l'hôtel",
    turns: [
      { who: 'other', en: 'Good evening! How are you?', fr: 'Bonsoir ! Comment allez-vous ?' },
      {
        who: 'you',
        en: 'I am fine, thank you.',
        fr: 'Je vais bien, merci.',
        wrong: ["You're welcome, good night.", 'Sorry, excuse me, goodbye.'],
      },
      { who: 'other', en: 'Here you are.', fr: 'Tenez, voilà.' },
      {
        who: 'you',
        en: 'Thank you very much.',
        fr: 'Merci beaucoup.',
        wrong: ["You're welcome, goodbye.", 'No, not really, sorry.'],
      },
    ],
  },
  {
    id: 't1-d2',
    themeId: 't1',
    afterLesson: 't1-l5',
    title: 'Je ne comprends pas',
    place: 'Au restaurant',
    turns: [
      { who: 'other', en: 'Hello! How are you this evening?', fr: 'Bonjour ! Comment allez-vous ce soir ?' },
      {
        who: 'you',
        en: "Sorry, I don't understand.",
        fr: 'Désolé, je ne comprends pas.',
        wrong: ["You're welcome, goodbye.", 'Me too, thank you.'],
      },
      { who: 'other', en: 'Sorry! How are you?', fr: 'Pardon ! Comment allez-vous ?' },
      {
        who: 'you',
        en: 'I am fine, and you?',
        fr: 'Je vais bien, et vous ?',
        wrong: ['Yes, please, thank you.', 'Thank you, goodbye.'],
      },
      { who: 'other', en: 'Fine, thank you. Do you speak English?', fr: 'Bien, merci. Vous parlez anglais ?' },
      {
        who: 'you',
        en: 'Not really. Please speak slowly.',
        fr: "Pas vraiment. Parlez lentement, s'il vous plaît.",
        wrong: ['We are fine, thank you.', "You're welcome, good night."],
      },
    ],
  },
];

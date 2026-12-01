import type { Dialogue } from './types';

// Thème 1, Premiers mots : saluer dans la rue, remercier dans le bus, donner des nouvelles à la gare.
export const s1: Dialogue[] = [
  {
    id: 't1-s1',
    themeId: 't1',
    afterLesson: 't1-l1',
    title: 'Bonjour dans la rue',
    place: 'Dans la rue',
    turns: [
      { who: 'other', en: 'Hello! How are you?', fr: 'Bonjour ! Comment allez-vous ?' },
      {
        who: 'you',
        en: 'Hello! I am fine.',
        fr: 'Bonjour ! Je vais bien.',
        wrong: ['Goodbye! Good night.', 'Good evening! Goodbye.'],
      },
      { who: 'other', en: 'I am fine too. Goodbye!', fr: 'Moi aussi, je vais bien. Au revoir !' },
      { who: 'you', en: 'Goodbye!', fr: 'Au revoir !', wrong: ['Hello!', 'How are you?'] },
    ],
  },
  {
    id: 't1-s2',
    themeId: 't1',
    afterLesson: 't1-l2',
    title: 'Merci beaucoup !',
    place: 'Dans le bus',
    turns: [
      { who: 'other', en: 'Excuse me! Here you are.', fr: 'Excusez-moi ! Tenez, voilà.' },
      {
        who: 'you',
        en: 'Thank you very much!',
        fr: 'Merci beaucoup !',
        wrong: ["You're welcome, goodbye.", 'Excuse me, good night.'],
      },
      { who: 'other', en: "You're welcome!", fr: 'De rien !' },
      {
        who: 'you',
        en: 'Thank you, goodbye.',
        fr: 'Merci, au revoir.',
        wrong: ['Hello! How are you?', "You're welcome, goodbye."],
      },
    ],
  },
  {
    id: 't1-s4',
    themeId: 't1',
    afterLesson: 't1-l4',
    title: 'Des nouvelles',
    place: 'À la gare',
    turns: [
      { who: 'other', en: 'Hello! How are you two?', fr: 'Bonjour ! Comment allez-vous, tous les deux ?' },
      {
        who: 'you',
        en: 'We are fine, and you?',
        fr: 'Nous allons bien, et vous ?',
        wrong: ['Thank you very much, goodbye.', 'Sorry, excuse me, please.'],
      },
      { who: 'other', en: 'Fine, thank you. And Lucy? How is she?', fr: 'Bien, merci. Et Lucy ? Comment va-t-elle ?' },
      {
        who: 'you',
        en: 'She is fine, thank you.',
        fr: 'Elle va bien, merci.',
        wrong: ['Me too, thank you very much.', 'No, thank you, goodbye.'],
      },
      { who: 'other', en: 'OK! Goodbye, you two!', fr: "D'accord ! Au revoir, tous les deux !" },
      {
        who: 'you',
        en: 'Thank you, goodbye!',
        fr: 'Merci, au revoir !',
        wrong: ['Hello! How are you?', 'We are fine, and you?'],
      },
    ],
  },
];

import type { Dialogue } from './types';

// Scènes du thème 3 : chiffres, jours et heure (leçons 1, 2 et 4). Tom et Anna sont ceux du thème 2.

export const s3: Dialogue[] = [
  {
    id: 't3-s1',
    themeId: 't3',
    afterLesson: 't3-l1',
    title: "Une nuit à l'hôtel",
    place: "À l'accueil de l'hôtel",
    turns: [
      { who: 'other', en: 'Good evening! One night or two?', fr: 'Bonsoir ! Une nuit ou deux ?' },
      {
        who: 'you',
        en: 'One night, please.',
        fr: "Une nuit, s'il vous plaît.",
        wrong: ['What do you do?', 'I am retired.'],
      },
      { who: 'other', en: 'OK. What is your name?', fr: "D'accord. Comment vous appelez-vous ?" },
      {
        who: 'you',
        en: 'My name is Marie.',
        fr: "Je m'appelle Marie.",
        wrong: ['Very well, thank you.', 'I live in France.'],
      },
      { who: 'other', en: 'Thank you, Marie. For one or two?', fr: 'Merci, Marie. Pour une personne ou deux ?' },
      {
        who: 'you',
        en: 'For two, please. Thank you.',
        fr: "Pour deux, s'il vous plaît. Merci.",
        wrong: ['Not bad, and you?', 'I am from France.'],
      },
    ],
  },
  {
    id: 't3-s2',
    themeId: 't3',
    afterLesson: 't3-l2',
    title: 'Des pêches au marché',
    place: 'Au marché, devant les fruits',
    turns: [
      { who: 'other', en: 'Hello! Six or seven?', fr: 'Bonjour ! Six ou sept ?' },
      {
        who: 'you',
        en: 'Seven, please.',
        fr: "Sept, s'il vous plaît.",
        wrong: ['I am French.', 'Good night.'],
      },
      { who: 'other', en: 'OK! It is nine euros.', fr: "D'accord ! C'est neuf euros." },
      {
        who: 'you',
        en: 'Sorry, nine or five?',
        fr: 'Pardon, neuf ou cinq ?',
        wrong: ['Nice to meet you.', 'I live in France.'],
      },
      { who: 'other', en: 'Nine. Nine euros.', fr: 'Neuf. Neuf euros.' },
      {
        who: 'you',
        en: 'OK. Here you are. Thank you.',
        fr: "D'accord. Tenez, voilà. Merci.",
        wrong: ['I am a little tired.', 'Hello, how are you?'],
      },
    ],
  },
  {
    id: 't3-s4',
    themeId: 't3',
    afterLesson: 't3-l4',
    title: 'Tôt le matin',
    place: "Dans le hall de l'hôtel",
    turns: [
      { who: 'other', en: 'Good morning, Marie! Are we late?', fr: 'Bonjour, Marie ! On est en retard ?' },
      {
        who: 'you',
        en: "No, it is early. It is seven o'clock.",
        fr: 'Non, il est tôt. Il est sept heures.',
        wrong: ['Yes, very well. I live in France.', 'No, thank you. It is ten euros.'],
      },
      {
        who: 'other',
        en: 'OK. Can we meet Tom now?',
        fr: "D'accord. On peut voir Tom maintenant ?",
      },
      {
        who: 'you',
        en: 'No, not now. At noon.',
        fr: 'Non, pas maintenant. À midi.',
        wrong: ['Nice to meet you.', 'My name is Marie.'],
      },
      { who: 'other', en: 'And Anna? What time?', fr: 'Et Anna ? À quelle heure ?' },
      {
        who: 'you',
        en: 'At eight in the evening.',
        fr: 'À huit heures du soir.',
        wrong: ['Not bad, and you?', 'Yes, I am French.'],
      },
    ],
  },
];

import type { Dialogue } from './types';

// Scènes des leçons 1, 2 et 4 du thème 5 « En voyage ».

export const s5: Dialogue[] = [
  {
    id: 't5-s1',
    themeId: 't5',
    afterLesson: 't5-l1',
    title: "L'enregistrement",
    place: "Au comptoir de l'aéroport",
    turns: [
      { who: 'other', en: 'Good morning! Your passport, please.', fr: "Bonjour ! Votre passeport, s'il vous plaît." },
      {
        who: 'you',
        en: 'Good morning. This is my passport.',
        fr: 'Bonjour. Voici mon passeport.',
        wrong: ['Good morning. A table for two, please.', 'Good morning. I would like a tea.'],
      },
      { who: 'other', en: 'Thank you. One suitcase?', fr: 'Merci. Une valise ?' },
      {
        who: 'you',
        en: 'Yes, one suitcase. Here is my ticket.',
        fr: 'Oui, une valise. Voici mon billet.',
        wrong: ['Yes, chicken with vegetables, please.', 'No, I am from France, and you?'],
      },
      {
        who: 'other',
        en: 'Your flight is late: gate nine, at noon.',
        fr: 'Votre vol est en retard : porte neuf, à midi.',
      },
      {
        who: 'you',
        en: 'OK, thank you. Where is the gate?',
        fr: "D'accord, merci. Où est la porte d'embarquement ?",
        wrong: ['OK, a table outside, please.', 'OK, tonight at eight, thank you.'],
      },
    ],
  },
  {
    id: 't5-s2',
    themeId: 't5',
    afterLesson: 't5-l2',
    title: 'Le soir, à la réception',
    place: "À l'accueil de l'hôtel",
    turns: [
      { who: 'other', en: 'Good evening! What room are you in?', fr: 'Bonsoir ! Quelle est votre chambre ?' },
      {
        who: 'you',
        en: 'Room six. My key, please.',
        fr: "Chambre six. Ma clé, s'il vous plaît.",
        wrong: ['A table for two, please.', 'I am from France, and you?'],
      },
      { who: 'other', en: 'Here is your key. Good night!', fr: 'Voici votre clé. Bonne nuit !' },
      {
        who: 'you',
        en: 'Thank you. What time is breakfast?',
        fr: 'Merci. À quelle heure est le petit-déjeuner ?',
        wrong: ['Thank you. Is this table free?', 'Thank you. Do you have soup?'],
      },
      {
        who: 'other',
        en: 'Breakfast is from seven to ten.',
        fr: 'Le petit-déjeuner est de sept heures à dix heures.',
      },
      {
        who: 'you',
        en: 'Very good. Thank you, good night.',
        fr: 'Très bien. Merci, bonne nuit.',
        wrong: ['Very good. Chicken with vegetables, please.', "Very good. I don't work."],
      },
    ],
  },
  {
    id: 't5-s4',
    themeId: 't5',
    afterLesson: 't5-l4',
    title: 'En taxi pour la gare',
    place: 'Dans un taxi',
    turns: [
      { who: 'other', en: 'Hello! Taxi? Where do you want to go?', fr: 'Bonjour ! Un taxi ? Où voulez-vous aller ?' },
      {
        who: 'you',
        en: 'The station, please.',
        fr: "À la gare, s'il vous plaît.",
        wrong: ['The menu, please.', 'My key, please.'],
      },
      {
        who: 'other',
        en: 'OK. The station is far.',
        fr: "D'accord. La gare, c'est loin.",
      },
      {
        who: 'you',
        en: 'OK. How much is it?',
        fr: "D'accord. C'est combien ?",
        wrong: ['OK. What time is breakfast?', 'OK. Where is my room?'],
      },
      { who: 'other', en: 'It is ten euros. Cash or card?', fr: "C'est dix euros. En espèces ou par carte ?" },
      {
        who: 'you',
        en: 'Cash, please. Thank you.',
        fr: "En espèces, s'il vous plaît. Merci.",
        wrong: ['A salad, please. And bread.', 'My passport, please. Room six.'],
      },
    ],
  },
];

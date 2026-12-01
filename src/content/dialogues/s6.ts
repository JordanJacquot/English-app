import type { Dialogue } from './types';

// Scènes du thème 6 « Discuter », pour les leçons 1, 2 et 4.

export const s6: Dialogue[] = [
  {
    id: 't6-s1',
    themeId: 't6',
    afterLesson: 't6-l1',
    title: 'Une famille de Londres',
    place: "Au petit-déjeuner, à l'hôtel",
    turns: [
      { who: 'other', en: 'Hello! Where are you from?', fr: "Bonjour ! Vous venez d'où ?" },
      {
        who: 'you',
        en: 'I am from France. And you?',
        fr: 'Je viens de France. Et vous ?',
        wrong: ['A glass of water, please.', 'Can I pay by card?'],
      },
      {
        who: 'other',
        en: 'London. This is my wife, Kate, and my mother.',
        fr: 'De Londres. Voici ma femme, Kate, et ma mère.',
      },
      {
        who: 'you',
        en: 'Hello! My name is Marie.',
        fr: "Bonjour ! Je m'appelle Marie.",
        wrong: ['Yes, more bread, please.', 'It is on the left.'],
      },
      { who: 'other', en: 'Do you have children, Marie?', fr: 'Vous avez des enfants, Marie ?' },
      {
        who: 'you',
        en: 'One daughter. She is in Lyon with my husband.',
        fr: 'Une fille. Elle est à Lyon avec mon mari.',
        wrong: ['One ticket to the station, please. Thank you.', 'One coffee and a tea, please. Thank you.'],
      },
    ],
  },
  {
    id: 't6-s2',
    themeId: 't6',
    afterLesson: 't6-l2',
    title: 'Quel temps demain ?',
    place: "À l'arrêt de bus",
    turns: [
      { who: 'other', en: 'Good morning! It is very cold today.', fr: "Bonjour ! Il fait très froid aujourd'hui." },
      {
        who: 'you',
        en: 'Yes! What is the weather like tomorrow?',
        fr: 'Oui ! Quel temps fera-t-il demain ?',
        wrong: ['Yes! A table outside for two, please.', 'Yes! Chicken with vegetables for me, please.'],
      },
      { who: 'other', en: 'Tomorrow? Rain, and very cold too.', fr: 'Demain ? De la pluie, et très froid aussi.' },
      {
        who: 'you',
        en: 'No! And on Sunday?',
        fr: 'Non ! Et dimanche ?',
        wrong: ['I have two children.', 'My name is Marie.'],
      },
      { who: 'other', en: 'Sunday is sunny and hot.', fr: 'Dimanche, il y a du soleil et il fait chaud.' },
      {
        who: 'you',
        en: 'Very good! Thank you very much.',
        fr: 'Très bien ! Merci beaucoup.',
        wrong: ['A salad and soup, please.', 'Is this table free, please?'],
      },
    ],
  },
  {
    id: 't6-s4',
    themeId: 't6',
    afterLesson: 't6-l4',
    title: 'Un film au jardin',
    place: "Dans une maison d'hôtes",
    turns: [
      { who: 'other', en: 'Hello! Do you like my garden?', fr: 'Bonjour ! Vous aimez mon jardin ?' },
      {
        who: 'you',
        en: 'Yes, I love it. Very nice!',
        fr: "Oui, je l'adore. Très agréable !",
        wrong: ["Yes, it is three o'clock.", 'Yes, my flight is late.'],
      },
      {
        who: 'other',
        en: 'I love music. What do you like?',
        fr: "J'adore la musique. Et vous, qu'est-ce que vous aimez ?",
      },
      {
        who: 'you',
        en: 'I love cooking. And walking too.',
        fr: "J'adore la cuisine. Et la marche aussi.",
        wrong: ['I would like a tea, please.', 'I have a reservation, thank you.'],
      },
      {
        who: 'other',
        en: 'Tonight, my favorite film, in the garden. OK?',
        fr: "Ce soir, mon film préféré, dans le jardin. D'accord ?",
      },
      {
        who: 'you',
        en: 'Yes, I would like that. Thank you!',
        fr: 'Oui, avec plaisir. Merci !',
        wrong: ['Yes, it is on the left, thank you.', 'Yes, I am from France. Thank you!'],
      },
    ],
  },
];

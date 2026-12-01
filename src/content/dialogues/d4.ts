import type { Dialogue } from './types';

// Petites conversations du thème 4 : commander au café, puis finir le repas et payer.

export const d4: Dialogue[] = [
  {
    id: 't4-d1',
    themeId: 't4',
    afterLesson: 't4-l3',
    title: 'Commander au café',
    place: 'Au café',
    turns: [
      { who: 'other', en: 'Hello! What would you like?', fr: 'Bonjour ! Que désirez-vous ?' },
      {
        who: 'you',
        en: 'A tea with milk, please.',
        fr: "Un thé au lait, s'il vous plaît.",
        wrong: ['Very well, thank you.', 'Nice to meet you too.'],
      },
      {
        who: 'other',
        en: 'Here is the menu. We have soup today.',
        fr: "Voici la carte. Nous avons de la soupe aujourd'hui.",
      },
      {
        who: 'you',
        en: 'I would like a salad, please.',
        fr: "Je voudrais une salade, s'il vous plaît.",
        wrong: ['Good night, thank you very much.', 'I am retired, and you?'],
      },
      { who: 'other', en: 'A salad and a tea with milk. OK!', fr: "Une salade et un thé au lait. D'accord !" },
      {
        who: 'you',
        en: 'Thank you very much.',
        fr: 'Merci beaucoup.',
        wrong: ['Not bad, and you?', 'I have a reservation.'],
      },
    ],
  },
  {
    id: 't4-d2',
    themeId: 't4',
    afterLesson: 't4-l5',
    title: 'La fin du repas',
    place: 'Au restaurant',
    turns: [
      { who: 'other', en: 'Was the chicken good?', fr: 'Le poulet était bon ?' },
      {
        who: 'you',
        en: 'Yes, it was very good.',
        fr: "Oui, c'était très bon.",
        wrong: ['A table for two, please.', 'I am a little tired.'],
      },
      { who: 'other', en: 'A dessert? Or a coffee?', fr: 'Un dessert ? Ou un café ?' },
      {
        who: 'you',
        en: 'No, thank you. The bill, please.',
        fr: "Non, merci. L'addition, s'il vous plaît.",
        wrong: ['Yes, I have a reservation.', 'Good morning, how are you?'],
      },
      { who: 'other', en: 'Here you are. Card or cash?', fr: 'Voici. Carte ou espèces ?' },
      {
        who: 'you',
        en: 'Card, please. Thank you very much.',
        fr: "Par carte, s'il vous plaît. Merci beaucoup.",
        wrong: ['Chicken with vegetables, please.', 'Tonight at eight, thank you.'],
      },
    ],
  },
];

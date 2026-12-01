import type { Dialogue } from './types';

// Scènes du thème 4 pour les leçons 1, 2 et 4 : une boisson dans le train, un repas au snack, le plat du soir.

export const s4: Dialogue[] = [
  {
    id: 't4-s1',
    themeId: 't4',
    afterLesson: 't4-l1',
    title: 'Un café dans le train',
    place: 'Au bar du train',
    turns: [
      { who: 'other', en: 'Good morning! Coffee or tea?', fr: 'Bonjour ! Café ou thé ?' },
      {
        who: 'you',
        en: 'I would like a coffee, please.',
        fr: "Je voudrais un café, s'il vous plaît.",
        wrong: ['I am from France, and you?', 'My friend is very tired.'],
      },
      { who: 'other', en: 'With milk?', fr: 'Avec du lait ?' },
      {
        who: 'you',
        en: 'Yes, and a glass of water, please.',
        fr: "Oui, et un verre d'eau, s'il vous plaît.",
        wrong: ['Today is Friday, not Monday.', 'We live in France, and you?'],
      },
      { who: 'other', en: 'Here you are. Four euros, please.', fr: "Voilà. Quatre euros, s'il vous plaît." },
      {
        who: 'you',
        en: 'Here you are. Thank you very much.',
        fr: 'Tenez. Merci beaucoup.',
        wrong: ['Good evening, how are you?', 'I am French, and you?'],
      },
    ],
  },
  {
    id: 't4-s2',
    themeId: 't4',
    afterLesson: 't4-l2',
    title: 'Un repas sur le pouce',
    place: 'Au snack, à midi',
    turns: [
      { who: 'other', en: 'Hello! Here is the menu.', fr: 'Bonjour ! Voici la carte.' },
      {
        who: 'you',
        en: 'Thank you. Do you have soup?',
        fr: 'Merci. Avez-vous de la soupe ?',
        wrong: ['My friend is not from France.', "Yes, it is three o'clock."],
      },
      {
        who: 'other',
        en: 'No soup today. A salad or a sandwich?',
        fr: "Pas de soupe aujourd'hui. Une salade ou un sandwich ?",
      },
      {
        who: 'you',
        en: 'A sandwich, please. And a dessert.',
        fr: "Un sandwich, s'il vous plaît. Et un dessert.",
        wrong: ['I speak a little English.', 'We are fine, thank you.'],
      },
      { who: 'other', en: 'And a coffee?', fr: 'Et un café ?' },
      {
        who: 'you',
        en: 'No, thank you. Water, please.',
        fr: "Non, merci. De l'eau, s'il vous plaît.",
        wrong: ['Not bad, and you?', 'We live in France, too.'],
      },
    ],
  },
  {
    id: 't4-s4',
    themeId: 't4',
    afterLesson: 't4-l4',
    title: 'Le plat du soir',
    place: 'Au restaurant, le soir',
    turns: [
      { who: 'other', en: 'Good evening! Fish or meat tonight?', fr: 'Bonsoir ! Poisson ou viande ce soir ?' },
      {
        who: 'you',
        en: 'Fish, please. No meat for me.',
        fr: "Du poisson, s'il vous plaît. Pas de viande pour moi.",
        wrong: ['I am a little tired today.', 'Yesterday was Sunday, not Monday.'],
      },
      { who: 'other', en: 'The fish with vegetables?', fr: 'Le poisson avec des légumes ?' },
      {
        who: 'you',
        en: 'Yes, please. And more bread.',
        fr: "Oui, s'il vous plaît. Et encore du pain.",
        wrong: ['Good morning, how are you?', 'It is eight in the evening.'],
      },
      { who: 'other', en: 'Here is the bread. And your friend?', fr: 'Voici le pain. Et votre ami ?' },
      {
        who: 'you',
        en: 'He would like chicken with vegetables.',
        fr: 'Il voudrait du poulet avec des légumes.',
        wrong: ['We are from France, and you?', 'Tomorrow is Saturday, not Sunday.'],
      },
    ],
  },
];

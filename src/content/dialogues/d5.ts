import type { Dialogue } from './types';

// Petites conversations du thème 5 « En voyage ».

export const d5: Dialogue[] = [
  {
    id: 't5-d1',
    themeId: 't5',
    afterLesson: 't5-l3',
    title: "Arriver à l'hôtel",
    place: "À l'accueil de l'hôtel",
    turns: [
      { who: 'other', en: 'Good evening! Do you have a reservation?', fr: 'Bonsoir ! Avez-vous une réservation ?' },
      {
        who: 'you',
        en: 'Yes, I have a reservation.',
        fr: "Oui, j'ai une réservation.",
        wrong: ['A table outside, please.', "It is three o'clock."],
      },
      { who: 'other', en: 'What is your name, please?', fr: "Quel est votre nom, s'il vous plaît ?" },
      {
        who: 'you',
        en: 'My name is Marie.',
        fr: "Je m'appelle Marie.",
        wrong: ['I would like a coffee.', 'I am a little tired.'],
      },
      {
        who: 'other',
        en: 'Here is your key. Breakfast is at seven.',
        fr: 'Voici votre clé. Le petit-déjeuner est à sept heures.',
      },
      {
        who: 'you',
        en: 'Thank you very much. Good night.',
        fr: 'Merci beaucoup. Bonne nuit.',
        wrong: ['I would like a salad, please.', 'The bill, please. It was very good.'],
      },
    ],
  },
  {
    id: 't5-d2',
    themeId: 't5',
    afterLesson: 't5-l5',
    title: 'Perdu dans la rue',
    place: 'Dans la rue',
    turns: [
      { who: 'other', en: 'Hello! Are you OK?', fr: 'Bonjour ! Vous allez bien ?' },
      {
        who: 'you',
        en: 'No, I am lost. Can you help me?',
        fr: "Non, je suis perdu. Pouvez-vous m'aider ?",
        wrong: ['Yes, I have a reservation for two.', 'I would like a tea with milk.'],
      },
      { who: 'other', en: 'Yes, OK. Where do you want to go?', fr: "Oui, d'accord. Où voulez-vous aller ?" },
      {
        who: 'you',
        en: 'Where is the station, please?',
        fr: "Où est la gare, s'il vous plaît ?",
        wrong: ['It is ten euros, thank you.', 'I am from France, and you?'],
      },
      { who: 'other', en: 'It is far. The taxi is on the right.', fr: "C'est loin. Le taxi est à droite." },
      {
        who: 'you',
        en: 'OK. Thank you very much!',
        fr: "D'accord. Merci beaucoup !",
        wrong: ['A table outside, please.', "I am retired, I don't work."],
      },
    ],
  },
];

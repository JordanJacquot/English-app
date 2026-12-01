import type { Pattern } from './types';

// Phrases modèles du thème 4 : commander à boire et à manger, réserver, payer.

export const p4: Pattern[] = [
  {
    id: 't4-l1-p1',
    lessonId: 't4-l1',
    en: 'I would like {x}.',
    fr: 'Je voudrais {x}.',
    fillers: [
      { en: 'a coffee', fr: 'un café' },
      { en: 'a tea', fr: 'un thé' },
      { en: 'water', fr: "de l'eau" },
      { en: 'a glass of milk', fr: 'un verre de lait' },
    ],
  },
  {
    id: 't4-l2-p1',
    lessonId: 't4-l2',
    en: 'Do you have {x}?',
    fr: 'Avez-vous {x} ?',
    fillers: [
      { en: 'soup', fr: 'de la soupe' },
      { en: 'tea', fr: 'du thé' },
      { en: 'milk', fr: 'du lait' },
      { en: 'water', fr: "de l'eau" },
    ],
  },
  {
    id: 't4-l2-p2',
    lessonId: 't4-l2',
    en: '{x} and a coffee, please.',
    fr: "{x} et un café, s'il vous plaît.",
    fillers: [
      { en: 'A sandwich', fr: 'Un sandwich' },
      { en: 'A salad', fr: 'Une salade' },
      { en: 'Soup', fr: 'De la soupe' },
      { en: 'A dessert', fr: 'Un dessert' },
    ],
  },
  {
    id: 't4-l3-p1',
    lessonId: 't4-l3',
    en: 'A table for {x}, please.',
    fr: "Une table pour {x}, s'il vous plaît.",
    fillers: [
      { en: 'two', fr: 'deux' },
      { en: 'three', fr: 'trois' },
      { en: 'four', fr: 'quatre' },
      { en: 'six', fr: 'six' },
    ],
  },
  {
    id: 't4-l3-p2',
    lessonId: 't4-l3',
    en: 'I have a reservation for {x}.',
    fr: "J'ai une réservation pour {x}.",
    fillers: [
      { en: 'tonight', fr: 'ce soir' },
      { en: 'tomorrow', fr: 'demain' },
      { en: 'Saturday', fr: 'samedi' },
      { en: 'two', fr: 'deux' },
    ],
  },
  {
    id: 't4-l4-p1',
    lessonId: 't4-l4',
    en: 'More {x}, please.',
    fr: "Encore {x}, s'il vous plaît.",
    fillers: [
      { en: 'bread', fr: 'du pain' },
      { en: 'water', fr: "de l'eau" },
      { en: 'vegetables', fr: 'des légumes' },
      { en: 'chicken', fr: 'du poulet' },
      { en: 'milk', fr: 'du lait' },
    ],
  },
  {
    id: 't4-l4-p2',
    lessonId: 't4-l4',
    en: 'I would like {x} with vegetables.',
    fr: 'Je voudrais {x} avec des légumes.',
    fillers: [
      { en: 'the chicken', fr: 'le poulet' },
      { en: 'the fish', fr: 'le poisson' },
      { en: 'the meat', fr: 'la viande' },
    ],
  },
  {
    id: 't4-l5-p1',
    lessonId: 't4-l5',
    en: 'Can I pay {x}?',
    fr: 'Est-ce que je peux payer {x} ?',
    fillers: [
      { en: 'by card', fr: 'par carte' },
      { en: 'in cash', fr: 'en espèces' },
      { en: 'now', fr: 'maintenant' },
      { en: 'here', fr: 'ici' },
    ],
  },
  {
    id: 't4-l5-p2',
    lessonId: 't4-l5',
    en: 'The {x} was very good.',
    fr: 'Le {x} était très bon.',
    fillers: [
      { en: 'chicken', fr: 'poulet' },
      { en: 'fish', fr: 'poisson' },
      { en: 'dessert', fr: 'dessert' },
      { en: 'bread', fr: 'pain' },
    ],
  },
];

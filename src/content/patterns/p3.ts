import type { Pattern } from './types';

// Phrases modèles du thème 3 : chiffres, jours et heure.

export const p3: Pattern[] = [
  {
    id: 't3-l1-p1',
    lessonId: 't3-l1',
    en: 'For {x}, please.',
    fr: "Pour {x}, s'il vous plaît.",
    fillers: [
      { en: 'two', fr: 'deux' },
      { en: 'three', fr: 'trois' },
      { en: 'four', fr: 'quatre' },
      { en: 'five', fr: 'cinq' },
    ],
  },
  {
    id: 't3-l1-p2',
    lessonId: 't3-l1',
    en: 'One or {x}?',
    fr: 'Un ou {x} ?',
    fillers: [
      { en: 'two', fr: 'deux' },
      { en: 'three', fr: 'trois' },
      { en: 'four', fr: 'quatre' },
      { en: 'five', fr: 'cinq' },
    ],
  },
  {
    id: 't3-l2-p1',
    lessonId: 't3-l2',
    en: 'It is {x} euros.',
    fr: "C'est {x} euros.",
    fillers: [
      { en: 'six', fr: 'six' },
      { en: 'seven', fr: 'sept' },
      { en: 'eight', fr: 'huit' },
      { en: 'nine', fr: 'neuf' },
      { en: 'five', fr: 'cinq' },
    ],
  },
  {
    id: 't3-l2-p2',
    lessonId: 't3-l2',
    en: 'Ten or {x}?',
    fr: 'Dix ou {x} ?',
    fillers: [
      { en: 'six', fr: 'six' },
      { en: 'seven', fr: 'sept' },
      { en: 'eight', fr: 'huit' },
      { en: 'nine', fr: 'neuf' },
    ],
  },
  {
    id: 't3-l3-p1',
    lessonId: 't3-l3',
    en: 'Can we meet on {x}?',
    fr: 'On peut se voir {x} ?',
    fillers: [
      { en: 'Monday', fr: 'lundi' },
      { en: 'Wednesday', fr: 'mercredi' },
      { en: 'Friday', fr: 'vendredi' },
      { en: 'Sunday', fr: 'dimanche' },
    ],
  },
  {
    id: 't3-l3-p2',
    lessonId: 't3-l3',
    en: '{x} is fine.',
    fr: '{x}, ça me va.',
    fillers: [
      { en: 'Tuesday', fr: 'Mardi' },
      { en: 'Thursday', fr: 'Jeudi' },
      { en: 'Saturday', fr: 'Samedi' },
      { en: 'Sunday', fr: 'Dimanche' },
    ],
  },
  {
    id: 't3-l4-p1',
    lessonId: 't3-l4',
    en: "It is {x} o'clock.",
    fr: 'Il est {x} heures.',
    fillers: [
      { en: 'five', fr: 'cinq' },
      { en: 'seven', fr: 'sept' },
      { en: 'nine', fr: 'neuf' },
      { en: 'ten', fr: 'dix' },
    ],
  },
  {
    id: 't3-l4-p2',
    lessonId: 't3-l4',
    en: 'Can we meet {x}?',
    fr: 'On peut se voir {x} ?',
    fillers: [
      { en: 'now', fr: 'maintenant' },
      { en: 'at noon', fr: 'à midi' },
      { en: 'early', fr: 'tôt' },
      { en: "at five o'clock", fr: 'à cinq heures' },
    ],
  },
  {
    id: 't3-l5-p1',
    lessonId: 't3-l5',
    en: 'Today is {x}.',
    fr: "Aujourd'hui, c'est {x}.",
    fillers: [
      { en: 'Tuesday', fr: 'mardi' },
      { en: 'Thursday', fr: 'jeudi' },
      { en: 'Friday', fr: 'vendredi' },
      { en: 'Saturday', fr: 'samedi' },
    ],
  },
  {
    id: 't3-l5-p2',
    lessonId: 't3-l5',
    en: '{x} at eight.',
    fr: '{x} à huit heures.',
    fillers: [
      { en: 'Tomorrow', fr: 'Demain' },
      { en: 'Yesterday', fr: 'Hier' },
      { en: 'This morning', fr: 'Ce matin' },
      { en: 'On Sunday', fr: 'Dimanche' },
    ],
  },
];

import type { Pattern } from './types';

// Thème 1, Premiers mots : phrases modèles des cinq leçons.
export const p1: Pattern[] = [
  {
    id: 't1-l1-p1',
    lessonId: 't1-l1',
    en: 'Hello, {x}! How are you?',
    fr: 'Bonjour, {x} ! Comment ça va ?',
    fillers: [
      { en: 'Anna', fr: 'Anna' },
      { en: 'Tom', fr: 'Tom' },
      { en: 'Paul', fr: 'Paul' },
      { en: 'Marie', fr: 'Marie' },
    ],
  },
  {
    id: 't1-l2-p1',
    lessonId: 't1-l2',
    en: 'Thank you very much, {x}.',
    fr: 'Merci beaucoup, {x}.',
    fillers: [
      { en: 'goodbye', fr: 'au revoir' },
      { en: 'good night', fr: 'bonne nuit' },
      { en: 'Anna', fr: 'Anna' },
    ],
  },
  {
    id: 't1-l3-p1',
    lessonId: 't1-l3',
    en: 'OK, {x}.',
    fr: "D'accord, {x}.",
    fillers: [
      { en: 'thank you', fr: 'merci' },
      { en: 'I am fine', fr: 'je vais bien' },
      { en: 'good night', fr: 'bonne nuit' },
    ],
  },
  {
    id: 't1-l3-p2',
    lessonId: 't1-l3',
    en: 'No, {x}.',
    fr: 'Non, {x}.',
    fillers: [
      { en: 'not really', fr: 'pas vraiment' },
      { en: 'I am fine', fr: 'je vais bien' },
      { en: 'thank you very much', fr: 'merci beaucoup' },
    ],
  },
  {
    id: 't1-l4-p1',
    lessonId: 't1-l4',
    en: 'Yes, {x} fine.',
    fr: 'Oui, {x} bien.',
    fillers: [
      { en: 'I am', fr: 'je vais' },
      { en: 'we are', fr: 'nous allons' },
      { en: 'he is', fr: 'il va' },
      { en: 'she is', fr: 'elle va' },
    ],
  },
  {
    id: 't1-l5-p1',
    lessonId: 't1-l5',
    en: 'Can you {x}, please?',
    fr: "Pouvez-vous {x}, s'il vous plaît ?",
    fillers: [
      { en: 'repeat that', fr: 'répéter' },
      { en: 'speak slowly', fr: 'parler lentement' },
      { en: 'speak English', fr: 'parler anglais' },
    ],
  },
];

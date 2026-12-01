import type { Pattern } from './types';

// Phrases modèles du thème 5 « En voyage ».

export const p5: Pattern[] = [
  {
    id: 't5-l1-p1',
    lessonId: 't5-l1',
    en: 'This is {x}.',
    fr: 'Voici {x}.',
    fillers: [
      { en: 'my ticket', fr: 'mon billet' },
      { en: 'my suitcase', fr: 'ma valise' },
      { en: 'my passport', fr: 'mon passeport' },
      { en: 'my flight', fr: 'mon vol' },
    ],
  },
  {
    id: 't5-l1-p2',
    lessonId: 't5-l1',
    en: 'Where is {x}?',
    fr: 'Où est {x} ?',
    fillers: [
      { en: 'my suitcase', fr: 'ma valise' },
      { en: 'my ticket', fr: 'mon billet' },
      { en: 'the gate', fr: "la porte d'embarquement" },
      { en: 'the menu', fr: 'la carte' },
    ],
  },
  {
    id: 't5-l2-p1',
    lessonId: 't5-l2',
    en: 'A room for {x}, please.',
    fr: "Une chambre pour {x}, s'il vous plaît.",
    fillers: [
      { en: 'two', fr: 'deux' },
      { en: 'three', fr: 'trois' },
      { en: 'four', fr: 'quatre' },
      { en: 'tonight', fr: 'ce soir' },
    ],
  },
  {
    id: 't5-l2-p2',
    lessonId: 't5-l2',
    en: 'I have {x}.',
    fr: "J'ai {x}.",
    fillers: [
      { en: 'the key', fr: 'la clé' },
      { en: 'my ticket', fr: 'mon billet' },
      { en: 'a reservation', fr: 'une réservation' },
      { en: 'my passport', fr: 'mon passeport' },
    ],
  },
  {
    id: 't5-l3-p1',
    lessonId: 't5-l3',
    en: 'It is {x}.',
    fr: "C'est {x}.",
    fillers: [
      { en: 'near here', fr: "près d'ici" },
      { en: 'far', fr: 'loin' },
      { en: 'on the left', fr: 'à gauche' },
      { en: 'straight ahead', fr: 'tout droit' },
    ],
  },
  {
    id: 't5-l3-p2',
    lessonId: 't5-l3',
    en: '{x} is on the right.',
    fr: '{x} est à droite.',
    fillers: [
      { en: 'The gate', fr: "La porte d'embarquement" },
      { en: 'My room', fr: 'Ma chambre' },
      { en: 'The bathroom', fr: 'La salle de bain' },
    ],
  },
  {
    id: 't5-l4-p1',
    lessonId: 't5-l4',
    en: 'A ticket for {x}, please.',
    fr: "Un billet pour {x}, s'il vous plaît.",
    fillers: [
      { en: 'Paris', fr: 'Paris' },
      { en: 'the bus', fr: 'le bus' },
      { en: 'tomorrow', fr: 'demain' },
      { en: 'Friday', fr: 'vendredi' },
    ],
  },
  {
    id: 't5-l4-p2',
    lessonId: 't5-l4',
    en: 'How much is {x}?',
    fr: 'Combien coûte {x} ?',
    fillers: [
      { en: 'the ticket', fr: 'le billet' },
      { en: 'the taxi', fr: 'le taxi' },
      { en: 'the room', fr: 'la chambre' },
      { en: 'the train', fr: 'le train' },
    ],
  },
  {
    id: 't5-l5-p1',
    lessonId: 't5-l5',
    en: 'I lost {x}.',
    fr: "J'ai perdu {x}.",
    fillers: [
      { en: 'my key', fr: 'ma clé' },
      { en: 'my suitcase', fr: 'ma valise' },
      { en: 'my card', fr: 'ma carte bancaire' },
    ],
  },
  {
    id: 't5-l5-p2',
    lessonId: 't5-l5',
    en: '{x} is lost.',
    fr: '{x} est perdu.',
    fillers: [
      { en: 'My friend', fr: 'Mon ami' },
      { en: 'My passport', fr: 'Mon passeport' },
      { en: 'My ticket', fr: 'Mon billet' },
    ],
  },
];

import type { Pattern } from './types';

// Phrases modèles du thème 2 « Se présenter ».

export const p2: Pattern[] = [
  {
    id: 't2-l1-p1',
    lessonId: 't2-l1',
    en: '{x}, this is my friend.',
    fr: '{x}, voici mon ami.',
    fillers: [
      { en: 'Hello', fr: 'Bonjour' },
      { en: 'Excuse me', fr: 'Excusez-moi' },
      { en: 'Good evening', fr: 'Bonsoir' },
    ],
  },
  {
    id: 't2-l2-p1',
    lessonId: 't2-l2',
    en: 'I am from {x}.',
    fr: 'Je viens {x}.',
    fillers: [
      { en: 'France', fr: 'de France' },
      { en: 'Paris', fr: 'de Paris' },
      { en: 'London', fr: 'de Londres' },
      { en: 'Lyon', fr: 'de Lyon' },
    ],
  },
  {
    id: 't2-l2-p2',
    lessonId: 't2-l2',
    en: 'Where {x} from?',
    fr: "D'où {x} ?",
    fillers: [
      { en: 'are you', fr: 'venez-vous' },
      { en: 'is he', fr: 'vient-il' },
      { en: 'is she', fr: 'vient-elle' },
      { en: 'is your friend', fr: 'vient votre ami' },
    ],
  },
  {
    id: 't2-l3-p1',
    lessonId: 't2-l3',
    en: 'I am {x}.',
    fr: 'Je suis {x}.',
    fillers: [
      { en: 'a little tired', fr: 'un peu fatigué' },
      { en: 'very happy', fr: 'très content' },
      { en: 'sorry', fr: 'désolé' },
    ],
  },
  {
    id: 't2-l3-p2',
    lessonId: 't2-l3',
    en: 'We are {x}.',
    fr: 'Nous sommes {x}.',
    fillers: [
      { en: 'very happy', fr: 'très contents' },
      { en: 'a little tired', fr: 'un peu fatigués' },
      { en: 'French', fr: 'français' },
    ],
  },
  {
    id: 't2-l4-p1',
    lessonId: 't2-l4',
    en: 'My friend is {x}.',
    fr: 'Mon ami est {x}.',
    fillers: [
      { en: 'retired', fr: 'à la retraite' },
      { en: 'young', fr: 'jeune' },
      { en: 'old', fr: 'vieux' },
      { en: 'French', fr: 'français' },
    ],
  },
  {
    id: 't2-l4-p2',
    lessonId: 't2-l4',
    en: 'Are you {x}?',
    fr: 'Vous êtes {x} ?',
    fillers: [
      { en: 'retired', fr: 'à la retraite' },
      { en: 'French', fr: 'français' },
      { en: 'from Lyon', fr: 'de Lyon' },
      { en: 'happy', fr: 'content' },
    ],
  },
  {
    id: 't2-l5-p1',
    lessonId: 't2-l5',
    en: 'Can you {x}, please?',
    fr: "Pouvez-vous {x}, s'il vous plaît ?",
    fillers: [
      { en: 'write your name', fr: 'écrire votre nom' },
      { en: 'speak French', fr: 'parler français' },
      { en: 'speak slowly', fr: 'parler lentement' },
    ],
  },
  {
    id: 't2-l5-p2',
    lessonId: 't2-l5',
    en: 'Can you say it {x}?',
    fr: 'Pouvez-vous le dire {x} ?',
    fillers: [
      { en: 'again', fr: 'encore une fois' },
      { en: 'slowly', fr: 'lentement' },
      { en: 'in English', fr: 'en anglais' },
      { en: 'in French', fr: 'en français' },
    ],
  },
];

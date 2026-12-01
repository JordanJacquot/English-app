import type { Dialogue } from './types';

// Scènes des leçons 1, 2 et 4 du thème 2 « Se présenter ».

export const s2: Dialogue[] = [
  {
    id: 't2-s1',
    themeId: 't2',
    afterLesson: 't2-l1',
    title: 'On vous présente Anna',
    place: 'Dans un café',
    turns: [
      {
        who: 'other',
        en: 'Hello! This is my friend Anna.',
        fr: 'Bonjour ! Voici mon amie Anna.',
      },
      {
        who: 'you',
        en: 'Hello, Anna. Nice to meet you.',
        fr: 'Bonjour, Anna. Enchanté.',
        wrong: ['Goodbye, Anna. Thank you very much.', 'No, thank you, Anna. Not really.'],
      },
      {
        who: 'other',
        en: 'Nice to meet you too. What is your name?',
        fr: 'Enchantée aussi. Comment vous appelez-vous ?',
      },
      {
        who: 'you',
        en: 'My name is Marie.',
        fr: "Je m'appelle Marie.",
        wrong: ['We are fine, thank you.', 'No, not really.'],
      },
      {
        who: 'other',
        en: 'And how are you, Marie?',
        fr: 'Et comment allez-vous, Marie ?',
      },
      {
        who: 'you',
        en: 'I am fine, thank you. And you?',
        fr: 'Je vais bien, merci. Et vous ?',
        wrong: ['This is my friend Paul. Good night!', 'Goodbye, Anna. Thank you very much.'],
      },
    ],
  },
  {
    id: 't2-s2',
    themeId: 't2',
    afterLesson: 't2-l2',
    title: 'Dans le train',
    place: 'Dans un train',
    turns: [
      {
        who: 'other',
        en: 'Excuse me, are you from France?',
        fr: 'Excusez-moi, vous venez de France ?',
      },
      {
        who: 'you',
        en: 'Yes, I am from France.',
        fr: 'Oui, je viens de France.',
        wrong: ['I am fine, thank you.', 'This is my friend Paul.'],
      },
      {
        who: 'other',
        en: 'I live in France too! Where do you live?',
        fr: "J'habite en France aussi ! Où habitez-vous ?",
      },
      {
        who: 'you',
        en: 'I live in Lyon. And you?',
        fr: "J'habite à Lyon. Et vous ?",
        wrong: ['Yes, my name is Marie.', 'Good evening, how are you?'],
      },
      {
        who: 'other',
        en: 'In Paris. And your friend? Is he French?',
        fr: 'À Paris. Et votre ami ? Il est français ?',
      },
      {
        who: 'you',
        en: 'Yes, he is from Lyon too.',
        fr: 'Oui, il vient de Lyon aussi.',
        wrong: ['We are fine, thank you very much.', 'Yes, please. Thank you, goodbye.'],
      },
    ],
  },
  {
    id: 't2-s4',
    themeId: 't2',
    afterLesson: 't2-l4',
    title: 'Une enfant curieuse',
    place: 'Sur la plage',
    turns: [
      {
        who: 'other',
        en: 'Hello! I am seven. How old are you?',
        fr: "Bonjour ! J'ai sept ans. Quel âge avez-vous ?",
      },
      {
        who: 'you',
        en: 'I am retired. And you are young!',
        fr: 'Je suis à la retraite. Et toi, tu es jeune !',
        wrong: ['I live in France, thank you.', 'This is my friend Paul, from France.'],
      },
      {
        who: 'other',
        en: "Retired? You don't work?",
        fr: 'À la retraite ? Vous ne travaillez pas ?',
      },
      {
        who: 'you',
        en: "No, I don't work. And you?",
        fr: 'Non, je ne travaille pas. Et toi ?',
        wrong: ['Yes, I am from France.', 'Very well, thank you.'],
      },
      {
        who: 'other',
        en: 'No! I am young. This is my friend Sam.',
        fr: 'Non ! Je suis jeune. Voici mon ami Sam.',
      },
      {
        who: 'you',
        en: 'Hello, Sam. Nice to meet you.',
        fr: 'Bonjour, Sam. Enchanté.',
        wrong: ['I am retired, thank you.', 'No, I am not tired, Sam.'],
      },
    ],
  },
];

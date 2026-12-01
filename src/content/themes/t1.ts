import type { Theme } from '../types';

// Aide à la prononciation, la même pour tout le programme (thèmes 1 à 6). Un même mot anglais a toujours la
// même transcription, seul ou dans une phrase, dans tous les thèmes :
// th sourd = f (thank : fènk), th sonore = z (that : zèt, the : zeu, this : ziss),
// son « a » de thank, am, and = è, son « a » long de far, father = a (far, fazeur),
// son « i » long = i (please : pliz), son « aï » = aï (fine : faïnn), son « èï » = èï (maybe : mèïbi),
// son « eu » de but, much = eu (meutch), et de même le son faible des syllabes sans accent
// (a : eu, today : teudèï, welcome : ouèlkeum), son « eur » de work = eur (oueurk),
// w = ou (we : oui), son « o » long = ô (no : nô), son « o » ouvert = o (not : not, call : kol, water : ouoteur),
// son « aou » = aou (how : haou), son « ou » = ou (do : dou, to, two, too : tou),
// ch anglais = tch (much : meutch), sh = ch (she : chi), j et g doux = dj (message : mèsidj),
// fin en -tion = cheun (station : stèïcheun), fin en -ble, -tle = beul, teul (table : tèïbeul, little : liteul),
// s final prononcé après une voyelle = ss, pour qu'on ne le taise pas (yes : yèss, this : ziss, bus : beuss) ;
// après une consonne il reste simple (six : siks, cats : kèts) ; le s qui sonne z s'écrit z (is : iz).
// n final ou devant une consonne, après a, i, ï, o ou ô : nn, pour qu'on ne le lise pas en son nasal
// (in : inn, fine : faïnn, phone : fônn, don't : dônnt, English : innglich) ; eun, èn, oun et la fin -ing restent
// simples (seven : sèveun, ten : tèn, noon : noun, morning). from = freum, one = oueun (son « eu »).
// Pas de ponctuation finale dans l'aide ; les virgules restent pour marquer la pause.

export const t1: Theme = {
  id: 't1',
  title: 'Premiers mots',
  lessons: [
    {
      id: 't1-l1',
      themeId: 't1',
      title: 'Bonjour et au revoir',
      items: [
        { id: 't1-l1-hello', en: 'Hello', fr: 'Bonjour', say: 'hèlô', kind: 'word' },
        { id: 't1-l1-goodbye', en: 'Goodbye', fr: 'Au revoir', say: 'goud baï', kind: 'word' },
        { id: 't1-l1-good-evening', en: 'Good evening', fr: 'Bonsoir', say: 'goud ivning', kind: 'word' },
        { id: 't1-l1-good-night', en: 'Good night', fr: 'Bonne nuit', say: 'goud naït', kind: 'word' },
        { id: 't1-l1-fine', en: 'Fine', fr: 'Bien', say: 'faïnn', kind: 'word' },
        { id: 't1-l1-how-are-you', en: 'How are you?', fr: 'Comment ça va ?', say: 'haou ar you', kind: 'phrase' },
        { id: 't1-l1-i-am-fine', en: 'I am fine.', fr: 'Je vais bien.', say: 'aï èm faïnn', kind: 'phrase' },
      ],
    },
    {
      id: 't1-l2',
      themeId: 't1',
      title: "Merci et s'il vous plaît",
      items: [
        { id: 't1-l2-thank-you', en: 'Thank you', fr: 'Merci', say: 'fènk you', kind: 'word' },
        { id: 't1-l2-please', en: 'Please', fr: "S'il vous plaît", say: 'pliz', kind: 'word' },
        { id: 't1-l2-youre-welcome', en: "You're welcome", fr: 'De rien', say: 'yor ouèlkeum', kind: 'word' },
        { id: 't1-l2-sorry', en: 'Sorry', fr: 'Désolé', say: 'sori', kind: 'word' },
        { id: 't1-l2-excuse-me', en: 'Excuse me', fr: 'Excusez-moi', say: 'ekskiouz mi', kind: 'word' },
        {
          id: 't1-l2-thank-you-very-much',
          en: 'Thank you very much.',
          fr: 'Merci beaucoup.',
          say: 'fènk you vèri meutch',
          kind: 'phrase',
        },
        {
          id: 't1-l2-thank-you-goodbye',
          en: 'Thank you, goodbye.',
          fr: 'Merci, au revoir.',
          say: 'fènk you, goud baï',
          kind: 'phrase',
        },
      ],
    },
    {
      id: 't1-l3',
      themeId: 't1',
      title: 'Oui, non, peut-être',
      items: [
        { id: 't1-l3-yes', en: 'Yes', fr: 'Oui', say: 'yèss', kind: 'word' },
        { id: 't1-l3-no', en: 'No', fr: 'Non', say: 'nô', kind: 'word' },
        { id: 't1-l3-maybe', en: 'Maybe', fr: 'Peut-être', say: 'mèïbi', kind: 'word' },
        { id: 't1-l3-ok', en: 'OK', fr: "D'accord", say: 'ôkèï', kind: 'word' },
        { id: 't1-l3-not-really', en: 'Not really', fr: 'Pas vraiment', say: 'not rili', kind: 'word' },
        { id: 't1-l3-yes-thank-you', en: 'Yes, thank you.', fr: 'Oui, merci.', say: 'yèss, fènk you', kind: 'phrase' },
        { id: 't1-l3-no-thank-you', en: 'No, thank you.', fr: 'Non, merci.', say: 'nô, fènk you', kind: 'phrase' },
      ],
    },
    {
      id: 't1-l4',
      themeId: 't1',
      title: 'Moi, toi, nous',
      items: [
        { id: 't1-l4-i', en: 'I', fr: 'Je', say: 'aï', kind: 'word' },
        { id: 't1-l4-you', en: 'You', fr: 'Tu, vous', say: 'you', kind: 'word' },
        { id: 't1-l4-we', en: 'We', fr: 'Nous', say: 'oui', kind: 'word' },
        { id: 't1-l4-he', en: 'He', fr: 'Il', say: 'hi', kind: 'word' },
        { id: 't1-l4-she', en: 'She', fr: 'Elle', say: 'chi', kind: 'word' },
        { id: 't1-l4-me-too', en: 'Me too', fr: 'Moi aussi', say: 'mi tou', kind: 'word' },
        {
          id: 't1-l4-i-am-fine-and-you',
          en: 'I am fine, and you?',
          fr: 'Je vais bien, et toi ?',
          say: 'aï èm faïnn, ènd you',
          kind: 'phrase',
        },
        { id: 't1-l4-we-are-fine', en: 'We are fine.', fr: 'Nous allons bien.', say: 'oui ar faïnn', kind: 'phrase' },
      ],
    },
    {
      id: 't1-l5',
      themeId: 't1',
      title: 'Je ne comprends pas',
      items: [
        { id: 't1-l5-understand', en: 'Understand', fr: 'Comprendre', say: 'eundeurstènd', kind: 'word' },
        { id: 't1-l5-speak', en: 'Speak', fr: 'Parler', say: 'spik', kind: 'word' },
        { id: 't1-l5-slowly', en: 'Slowly', fr: 'Lentement', say: 'slôli', kind: 'word' },
        { id: 't1-l5-repeat', en: 'Repeat', fr: 'Répéter', say: 'ripit', kind: 'word' },
        { id: 't1-l5-english', en: 'English', fr: 'Anglais', say: 'innglich', kind: 'word' },
        {
          id: 't1-l5-i-dont-understand',
          en: "I don't understand.",
          fr: 'Je ne comprends pas.',
          say: 'aï dônnt eundeurstènd',
          kind: 'phrase',
        },
        {
          id: 't1-l5-please-speak-slowly',
          en: 'Please speak slowly.',
          fr: "Parlez lentement, s'il vous plaît.",
          say: 'pliz spik slôli',
          kind: 'phrase',
        },
        {
          id: 't1-l5-can-you-repeat',
          en: 'Can you repeat that, please?',
          fr: "Pouvez-vous répéter, s'il vous plaît ?",
          say: 'kèn you ripit zèt, pliz',
          kind: 'phrase',
        },
      ],
    },
  ],
};

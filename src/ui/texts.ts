// Tous les textes que l'utilisatrice peut voir ou entendre décrire (étiquettes d'accessibilité comprises).
// Règles : français, mots simples, aucun tiret long, aucun mot technique, jamais de reproche.
// Devant « ! », « ? » et « : », une espace insécable (U+00A0), pour que le signe ne passe jamais seul à la ligne.
import type { Rng } from '../core/choices';

/** Un message tiré au hasard dans une liste d'encouragements (non vide). */
export function pick(list: readonly string[], rng: Rng): string {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const T = {
  common: {
    back: 'Retour',
    yes: 'Oui',
    no: 'Non',
  },

  home: {
    hello: 'Bonjour !',
    learned: (n: number): string => `Tu as appris ${plural(n, 'mot', 'mots')}`,
    days: (n: number): string => `Tu es venue ${plural(n, 'jour', 'jours')}`,
    doneToday: "Bravo, c'est fait pour aujourd'hui !",
    start: 'Commencer',
    startHint: 'la séance du jour',
    continue: 'Continuer',
    continueHint: 'une nouvelle séance',
    more: 'Aller plus loin',
    words: 'Mes mots',
    settings: 'Réglages',
    /** Avis calme quand le téléphone n'a pas de voix anglaise. */
    noVoice: "La voix anglaise n'est pas encore installée sur ce téléphone.",
    installVoice: 'Installer la voix anglaise',
  },

  settings: {
    title: 'Réglages',
    textSize: 'Taille du texte',
    sizes: {
      normal: 'Normal',
      grand: 'Grand',
      'tres-grand': 'Très grand',
    },
    slowVoice: 'Voix lente',
    slowVoiceHint: "L'anglais est dit plus doucement.",
    speakCards: 'Répéter au micro',
    speakCardsHint: 'Tu répètes les mots à voix haute.',
    testSound: 'Tester le son',
    testPhrase: 'Hello!',
    noVoice: "Le téléphone n'a pas encore la voix anglaise. Touche le bouton ci-dessous pour l'ajouter.",
    installVoice: 'Installer la voix anglaise',
  },

  more: {
    title: 'Aller plus loin',
    /** « 1 leçon sur 5 » : combien de leçons du thème sont faites. */
    count: (done: number, total: number): string => `${done} ${done <= 1 ? 'leçon' : 'leçons'} sur ${total}`,
    doIt: 'Faire cette leçon',
    redo: 'Refaire',
    soon: 'Bientôt',
    /** Étiquettes d'état (aussi lues par le lecteur d'écran). */
    stateDone: 'Faite',
    stateCurrent: 'En cours',
    /** Quand tout le programme est fini. */
    programDone: 'Bravo, tu as fait toutes les leçons ! Tu peux en refaire autant que tu veux.',
    /** Pictogramme de la coche d'une leçon faite. */
    check: '✓',
  },

  words: {
    title: 'Mes mots',
    /** Liste vide : accueil chaleureux, qui renvoie vers le gros bouton. */
    empty: "Tu n'as pas encore appris de mots. Touche le gros bouton ci-dessous pour commencer, ils viendront ici.",
    /** Étiquette du bouton d'écoute d'une ligne (lue par le lecteur d'écran). */
    listenTo: (en: string): string => `Écouter « ${en} »`,
  },

  session: {
    /** Messages après une bonne réponse, tirés au hasard. */
    right: ['Bravo !', 'Très bien !', "C'est ça !", 'Parfait !', 'Bien joué !', 'Exact !'],
    /** Message après une réponse fausse : neutre, sans reproche. */
    wrong: 'Pas tout à fait',
    /** Étiquette de la croix (bouton sans texte). */
    close: 'Arrêter la séance',
    /** Étiquette de la barre de progression. */
    progress: 'Avancement de la séance',
    cantSpeak: 'Je ne peux pas parler maintenant',
    /** Pendant que le téléphone vérifie le micro. */
    wait: 'Un instant...',
  },

  cards: {
    /** Pictogrammes des boutons ; le sens est donné par les étiquettes ci-dessous. */
    icons: {
      close: '✕',
      listen: '🔊',
      slow: '🐢',
      mic: '🎤',
    },
    listen: 'Écouter',
    slow: 'Écouter lentement',
    listenAgain: 'Réécouter',
    mic: 'Parler',
    next: 'Suivant',
    validate: 'Valider',
    recognizeAsk: 'Que veut dire :',
    listenAsk: 'Écoute, puis choisis ce que ça veut dire.',
    translateAsk: 'Comment dire en anglais :',
    orderAsk: 'Touche les mots dans le bon ordre.',
    orderSentence: 'Ta phrase',
    orderWords: 'Les mots à placer',
    speakAsk: 'Touche le micro et répète.',
    rightAnswer: 'La bonne réponse :',
    listening: "Je t'écoute",
    spokeWell: 'Bien dit !',
    spokeAlmost: 'Presque, écoute encore',
  },

  done: {
    /** Messages de fin de séance, tirés au hasard. */
    cheers: [
      'Belle séance !',
      'Bravo, tu avances bien !',
      'Encore un pas de plus !',
      'Tu peux être fière de toi !',
      "Super travail aujourd'hui !",
      "Quel beau moment d'anglais !",
    ],
    newToday: 'Ce que tu as découvert :',
    /** Quand tout le programme vient d'être fini. */
    programDone: 'Tu as découvert tous les mots du programme ! Tu peux continuer à les revoir quand tu veux.',
    continue: 'Continuer',
    stop: "C'est bon pour aujourd'hui",
    listenTo: (en: string): string => `Écouter « ${en} »`,
  },
} as const;

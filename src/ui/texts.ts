// Tous les textes que l'utilisatrice peut voir ou entendre décrire (étiquettes d'accessibilité comprises).
// Règles : français, mots simples, aucun tiret long, aucun mot technique, jamais de reproche.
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
    hello: 'Bonjour !',
    learned: (n: number): string => `Tu as appris ${plural(n, 'mot', 'mots')}`,
    days: (n: number): string => `Tu es venue ${plural(n, 'jour', 'jours')}`,
    doneToday: "Bravo, c'est fait pour aujourd'hui !",
    start: 'Commencer',
    startHint: 'la séance du jour',
    continue: 'Continuer',
    continueHint: 'une nouvelle séance',
    more: 'Aller plus loin',
    words: 'Mes mots',
    settings: 'Réglages',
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

  /** Écran provisoire des parties pas encore construites. */
  soon: {
    text: 'Cette partie arrive bientôt.',
  },

  session: {
    /** Messages après une bonne réponse, tirés au hasard. */
    right: ['Bravo !', 'Très bien !', "C'est ça !", 'Parfait !', 'Bien joué !', 'Exact !'],
    /** Message après une réponse fausse : neutre, sans reproche. */
    wrong: 'Pas tout à fait',
  },

  done: {
    /** Messages de fin de séance, tirés au hasard. */
    cheers: [
      'Belle séance !',
      'Bravo, tu avances bien !',
      'Encore un pas de plus !',
      'Tu peux être fière de toi !',
      "Super travail aujourd'hui !",
      "Quel beau moment d'anglais !",
    ],
  },
} as const;

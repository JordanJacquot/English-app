// Tous les textes que l'utilisatrice peut voir ou entendre décrire (étiquettes d'accessibilité comprises).
// Règles : français, mots simples, aucun tiret long, aucun mot technique, jamais de reproche.
// Devant « ! », « ? » et « : », une espace insécable (U+00A0), pour que le signe ne passe jamais seul à la ligne.
import type { Rng } from '../core/choices';

/** Un message tiré au hasard dans une liste d'encouragements (non vide). */
export function pick(list: readonly string[], rng: Rng): string {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Les mois, pour l'écran « Progrès » (jamais la date du téléphone : le même texte partout). */
const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

const monthName = (month: number): string => MONTHS[month] ?? MONTHS[0];
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const T = {
  common: {
    back: 'Retour',
    yes: 'Oui',
    no: 'Non',
  },

  home: {
    hello: 'Bonjour !',
    ready: "Prête pour l'anglais ?",
    /** Phrase complète, reprise par « Progrès ». */
    learned: (n: number): string => `Tu as appris ${plural(n, 'mot', 'mots')}`,
    /** Libellés des tuiles, sous le grand chiffre. */
    learnedLabel: (n: number): string => (n === 1 ? 'mot appris' : 'mots appris'),
    daysLabel: (n: number): string => (n === 1 ? 'jour de présence' : 'jours de présence'),
    /** Carte de la séance du jour. */
    today: 'Séance du jour',
    fresh: (n: number): string => plural(n, 'nouveau mot', 'nouveaux mots'),
    toReview: (n: number): string => plural(n, 'mot à revoir', 'mots à revoir'),
    /** Lignes en plus, seulement quand la séance en contient, chacune avec une petite icône. */
    withScene: 'une scène à écouter',
    withGame: 'un jeu',
    /** Séance de révision libre, quand il n'y a plus rien de nouveau ni rien à revoir. */
    reviewAll: 'Révision de tes mots',
    doneToday: "Bravo, c'est fait pour aujourd'hui !",
    start: 'Commencer',
    startHint: 'la séance du jour',
    continue: 'Continuer',
    /** Carte de la leçon en cours. */
    lesson: 'Leçon en cours',
    lessonOf: (index: number, count: number): string => `Leçon ${index} sur ${count}`,
    lessonProgress: 'Avancement de la leçon',
    /** Étiquettes du bouton jour / nuit (il montre la lune en mode jour, le soleil en mode nuit). */
    toNight: 'Passer en mode nuit',
    toDay: 'Passer en mode jour',
    /** Avis calme quand le téléphone n'a pas de voix anglaise. */
    noVoice: "La voix anglaise n'est pas encore installée sur ce téléphone.",
    installVoice: 'Installer la voix anglaise',
  },

  settings: {
    title: 'Réglages',
    appearance: 'Apparence',
    themes: { jour: 'Jour', nuit: 'Nuit' },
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
    title: 'Parcours',
    /** « 1 leçon sur 5 » : combien de leçons du thème sont faites. */
    count: (done: number, total: number): string => `${done} ${done <= 1 ? 'leçon' : 'leçons'} sur ${total}`,
    doIt: 'Faire cette leçon',
    redo: 'Refaire',
    soon: 'Bientôt',
    /** Étiquettes d'état (aussi lues par le lecteur d'écran). */
    stateDone: 'Faite',
    stateCurrent: 'En cours',
    /** Sous le titre d'une leçon : le lieu et le titre de sa scène. */
    sceneLine: (place: string, title: string): string => `${place} : ${title}`,
    /** Une leçon faite : rejouer sa scène (la conversation) ; la coche quand elle a déjà été jouée. */
    replayScene: 'Rejouer la scène',
    scenePlayed: 'Scène déjà jouée',
    /** Quand tout le programme est fini. */
    programDone: 'Bravo, tu as fait toutes les leçons ! Tu peux en refaire autant que tu veux.',
  },

  /** Barre d'onglets, en bas des écrans principaux. */
  tabs: {
    label: 'Menu',
    home: 'Accueil',
    more: 'Parcours',
    progress: 'Progrès',
    settings: 'Réglages',
  },

  /** L'écran « Progrès » : ce qu'elle sait, ce qui lui réussit, ce qui résiste encore. Ni note, ni pourcentage. */
  progress: {
    title: 'Progrès',
    /** Rien d'appris encore : accueil chaleureux, qui renvoie vers le gros bouton. */
    empty: 'Ici, tu verras tout ce que tu apprends. Touche le gros bouton ci-dessous pour commencer ta première séance.',
    where: "Où j'en suis",
    /** Libellés des trois tuiles, sous le grand chiffre. */
    goodLabel: (n: number): string => (n <= 1 ? 'bien retenu' : 'bien retenus'),
    currentLabel: 'en cours',
    difficultLabel: 'à revoir encore',
    /** Les scènes rejouées (conversations faites), sur toutes les scènes du programme. */
    scenes: (n: number, total: number): string =>
      `${n} ${n <= 1 ? 'situation jouée' : 'situations jouées'} sur ${total}`,
    strengths: 'Mes points forts',
    skills: {
      ecoute: "Comprendre à l'oreille",
      lecture: "Comprendre à l'écrit",
      ecriture: 'Écrire',
      parole: 'Parler',
    },
    /** Le mot de chaque niveau de jauge, de 0 (pas encore essayé) à 5. */
    levels: ['Pas encore essayé', 'Ça commence', 'Ça vient', 'Bien', 'Très bien', 'Excellent'],
    /** Texte de la jauge pour le lecteur d'écran : « Comprendre à l'oreille : bien ». */
    gauge: (skill: string, word: string): string => `${skill} : ${String(word).toLowerCase()}`,
    /** « Parler » quand les cartes où l'on parle sont coupées dans les réglages. */
    speakOff: 'Désactivé dans les réglages',
    difficult: 'Mes mots à revoir encore',
    difficultHint: "Ces mots demandent encore un peu d'entraînement. Ils reviennent plus souvent, en douceur.",
    /** Sous la liste, quand plus de mots résistent que la liste n'en montre. */
    difficultMore: 'et quelques autres, que tu retrouveras au fil des séances',
    reviewNow: 'Les revoir maintenant',
    month: 'Mon mois',
    /** « Décembre 2026 » : le mois avec une majuscule, puis l'année. */
    monthTitle: (month: number, year: number): string => `${capital(monthName(month))} ${year}`,
    months: MONTHS,
    /** Initiales des jours, du lundi au dimanche. */
    weekdays: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
    /** Un jour de la grille, lu par le lecteur d'écran ; et un jour où elle est venue. */
    day: (day: number, month = 0): string => `${day} ${monthName(month)}`,
    dayVisited: (day: number, month = 0): string => `${day} ${monthName(month)}, venue`,
    visits: (n: number): string => `Tu es venue ${plural(n, 'jour', 'jours')} ce mois-ci`,
    allWords: 'Tous mes mots',
    showAll: (n: number): string => `Voir tous mes mots (${n})`,
    hideAll: 'Cacher la liste',
    /** Étiquette du bouton d'écoute d'une ligne (lue par le lecteur d'écran). */
    listenTo: (en: string): string => `Écouter « ${en} »`,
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
    listen: 'Écouter',
    slow: 'Écouter lentement',
    listenAgain: 'Réécouter',
    mic: 'Parler',
    next: 'Suivant',
    validate: 'Valider',
    /** Surtitre de chaque carte, au-dessus du mot ; selon que l'élément est un mot ou une phrase. */
    titles: {
      discover: { word: 'Nouveau mot', phrase: 'Nouvelle phrase' },
      recognize: { word: 'Que veut dire ce mot ?', phrase: 'Que veut dire cette phrase ?' },
      listen: 'Écoute et choisis',
      translate: 'Comment dit-on ?',
      order: "Remets dans l'ordre",
      speak: 'À toi de le dire',
      truefalse: 'Vrai ou faux ?',
      gap: 'Quel mot manque ?',
      spell: 'Écris le mot',
      memory: 'Retrouve les paires',
      scene: 'Écoute la scène',
      hear: "Qu'est-ce que tu entends ?",
      build: 'Dis-le en anglais',
      reply: 'Que réponds-tu ?',
    },
    /** Vrai ou faux : « Thank you veut dire Merci », et les deux gros boutons. */
    means: 'veut dire',
    saysTrue: 'Vrai',
    saysFalse: 'Faux',
    /** Mot manquant : étiquette du trou dans la phrase (lue par le lecteur d'écran). */
    gapBlank: 'mot manquant',
    /** Épeler : les cases du mot, une case vide, les lettres à poser. */
    spellSlots: 'Ton mot',
    spellEmpty: 'Case vide',
    /** Une case remplie : sa lettre, et qu'un appui la rend. */
    spellFilled: (letter: string): string => `Lettre ${String(letter).toUpperCase()}, touche pour la rendre`,
    spellLetters: 'Les lettres',
    /** Lien discret pour passer un exercice, sans rien compter. */
    skip: 'Passer',
    orderAsk: 'Touche les mots dans le bon ordre.',
    orderSentence: 'Ta phrase',
    orderWords: 'Les mots à placer',
    speakAsk: 'Touche le micro et répète.',
    rightAnswer: 'La bonne réponse :',
    listening: "Je t'écoute",
    spokeWell: 'Bien dit !',
    spokeAlmost: 'Presque, écoute encore',
    /** Écouter la scène : le bouton rond pour tout réentendre depuis le début, la liste des bulles. */
    sceneReplay: 'Réécouter la scène',
    sceneTurns: 'La scène',
  },

  /** L'écran « Nouveau jeu », montré la première fois qu'un exercice apparaît : son nom et une phrase. */
  intro: {
    title: 'Nouveau jeu',
    ok: "J'ai compris",
    games: {
      truefalse: {
        name: 'Vrai ou faux',
        text: 'Lis le mot anglais et sa traduction, puis touche « Vrai » si elle est bonne, sinon « Faux ».',
      },
      gap: {
        name: 'Le mot manquant',
        text: 'Il manque un mot dans la phrase anglaise : aide-toi du français et touche le mot qui va dans le trou.',
      },
      spell: {
        name: 'Épeler',
        text: "Écoute le mot, puis touche les lettres dans l'ordre pour l'écrire.",
      },
      match: {
        name: 'Relier',
        text: "Relie chaque mot anglais à sa traduction : trace un trait du doigt, ou touche un mot puis l'autre.",
      },
      memory: {
        name: 'Paires cachées',
        text: 'Retourne les cartes deux par deux pour retrouver chaque mot anglais et sa traduction.',
      },
      hear: {
        name: 'Comprendre',
        text: "Écoute la phrase anglaise, puis touche ce qu'elle veut dire en français.",
      },
      build: {
        name: 'Fabriquer la phrase',
        text: "Lis la phrase en français et touche les mots anglais dans l'ordre pour la dire : deux mots sont en trop.",
      },
      reply: {
        name: 'Répondre',
        text: "Écoute ce que dit l'autre personne, choisis ta réponse, puis touche « Valider ».",
      },
      dialogue: {
        name: 'Petite conversation',
        text: "Une scène de tous les jours : écoute l'autre personne, puis choisis ta réponse et touche « Valider ».",
      },
    },
  },

  /** Une petite conversation : l'autre personne parle, elle choisit sa réponse. Jamais de reproche, aucun compte. */
  dialogue: {
    /** Étiquette de la croix (bouton sans texte). */
    close: 'Quitter la conversation',
    /** Étiquette du bouton d'écoute d'une bulle. */
    listen: 'Réécouter',
    /** Étiquette de la liste des bulles (lue par le lecteur d'écran). */
    conversation: 'La conversation',
    /** Au-dessus des trois réponses. */
    choose: 'Que réponds-tu ?',
    /** Après une réponse qui ne va pas : neutre, elle réessaie. */
    notQuite: 'Pas tout à fait, essaie une autre réponse.',
    /** À la fin, tiré au hasard. */
    cheers: [
      'Bravo, belle conversation !',
      'Bien joué, tu as su répondre !',
      'Super, tu as parlé anglais !',
    ],
    finish: 'Terminer',
  },

  /** Les deux jeux de la fin de séance, Relier et Paires cachées : jamais de score ni de message de reproche. */
  games: {
    /** Lien discret, toujours là : le jeu compte comme fait. */
    skip: 'Passer ce jeu',
    /** Relier : l'écran avant le jeu, qui se joue le téléphone tenu en largeur. */
    turnTitle: 'Tourne ton téléphone',
    turnText: 'Ce jeu se joue avec le téléphone tenu en largeur.',
    turnDone: "C'est fait",
    /** Relier : étiquette de la zone des mots (lue par le lecteur d'écran). */
    board: 'Relie chaque mot à sa traduction',
    matchDone: 'Bravo, tout est relié !',
    /**
     * Paires cachées : une carte encore cachée (lue par le lecteur d'écran), la langue d'une carte visible, en abrégé
     * pour tenir à 1rem dans une demi-largeur d'écran de 320 px.
     */
    cards: 'Les cartes',
    hidden: 'Carte cachée',
    tagEn: 'angl.',
    tagFr: 'fr.',
    /** Le nom complet d'une carte visible, lu par le lecteur d'écran à la place de l'abréviation. */
    faceEn: (word: string): string => `anglais : ${word}`,
    faceFr: (word: string): string => `français : ${word}`,
    memoryDone: 'Bravo, toutes les paires sont trouvées !',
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
    /** Libellé de la tuile, sous le nombre de mots découverts pendant la séance. */
    discovered: (n: number): string => (n === 1 ? 'mot découvert' : 'mots découverts'),
    newToday:'Ce que tu as découvert :',
    /** Quand tout le programme vient d'être fini. */
    programDone: 'Tu as découvert tous les mots du programme ! Tu peux continuer à les revoir quand tu veux.',
    continue: 'Continuer',
    stop: "C'est bon pour aujourd'hui",
    /** Carte proposée quand la séance vient de finir une leçon dont la scène n'a pas encore été jouée. */
    scene: 'Rejoue la scène',
    play: 'Jouer',
    listenTo: (en: string): string => `Écouter « ${en} »`,
  },
} as const;

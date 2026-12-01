# English-app : six nouveaux exercices

Date : 2026-12-01

## Intention

L'appli n'a que six sortes de cartes, toutes sur le même modèle. On l'étoffe avec de vrais exercices ludiques et
variés, pour que la personne qui apprend découvre régulièrement quelque chose de nouveau et ait envie de revenir.
Les règles d'apprentissage restent les mêmes : séances courtes, révision au bon moment, jamais de reproche.

## Décisions du demandeur

- Les six exercices proposés sont tous ajoutés : relier, paires cachées, épeler, vrai ou faux, petite conversation,
  mot manquant.
- « Relier » se joue téléphone à l'horizontale, pour profiter de la largeur de l'écran. Tout le reste de l'appli
  reste à la verticale.
- Ce chantier vient après la refonte visuelle : les exercices sont dessinés dans le nouveau style, dans les deux
  modes jour et nuit.

## Buts

- Six nouveaux exercices, chacun compréhensible sans explication écrite longue.
- Une découverte progressive : un nouvel exercice apparaît de temps en temps, présenté par un court écran
  « Nouveau jeu » la première fois.
- La séance du jour reste courte (environ 5 minutes).
- Aucun nouvel exercice ne bloque : chacun a un bouton pour passer, sans pénalité.

## Hors périmètre

- Images ou photos dans les exercices (le contenu n'en a pas).
- Chronomètre, score, classement, vies.
- Conversation libre avec une IA.
- Nouveaux thèmes de vocabulaire.

## Ce qui serait un échec

- Un exercice qu'elle ne comprend pas et où elle reste coincée.
- Un jeu qui fait baisser le niveau d'un mot parce qu'elle a tâtonné : tâtonner fait partie du jeu.
- Devoir régler la rotation de l'écran dans les paramètres du téléphone pour jouer à « Relier ».
- Une séance du jour qui devient longue.

## Les six exercices

### Relier (jeu, à l'horizontale)

Cinq mots anglais à gauche, leurs cinq traductions à droite, dans le désordre, chacun avec un point. Elle tire un
trait du doigt d'un point à l'autre ; un appui sur un mot puis sur l'autre marche aussi. Une bonne liaison reste en
vert ; une mauvaise s'efface doucement, sans message. Toucher un mot anglais le fait entendre.

Avant l'exercice, un écran montre un téléphone qui tourne, avec « Tourne ton téléphone ». L'appli passe elle-même à
l'horizontale et y reste pendant l'exercice, même si la rotation du téléphone est verrouillée, puis revient à la
verticale. Un bouton « Passer ce jeu » est toujours visible.

### Paires cachées (jeu)

Huit cartes retournées : quatre mots anglais et leurs quatre traductions. Elle en retourne deux ; si elles vont
ensemble, elles restent visibles, sinon elles se retournent après un instant. Retourner une carte anglaise la fait
entendre. Le jeu finit quand tout est retrouvé.

### Épeler (carte)

Elle entend le mot et voit sa traduction. Les lettres du mot sont proposées en tuiles mélangées, avec deux lettres
en trop ; elle les touche dans l'ordre. Une lettre mal placée se retire d'un appui. Réservé aux mots courts (dix
lettres au plus, espaces déjà placés), et jamais pour un mot tout juste découvert.

### Vrai ou faux (carte)

« Goodbye veut dire Bonjour ? » avec deux gros boutons, « Vrai » et « Faux ». Une fois sur deux la traduction
affichée est la bonne ; sinon c'est celle d'un autre mot de la même leçon.

### Mot manquant (carte)

Une phrase déjà apprise avec un trou, sa traduction en dessous, et trois mots au choix : « I ___ fine. » Le mot
retiré est un mot du programme, les deux autres viennent de la même leçon. La phrase complète est dite après la
réponse.

### Petite conversation (situation)

Une scène de la vie réelle, en quatre à six répliques : au café, à l'hôtel, à l'aéroport, pour se présenter. L'autre
personne parle (son et texte, traduction sous la phrase) ; à son tour, elle choisit la bonne réplique parmi trois,
toutes faites de mots déjà appris. Une réplique qui ne convient pas est simplement signalée et elle réessaie.
Douze conversations, deux par thème, écrites et relues comme le reste du contenu.

## Leur place dans l'appli (choix du concepteur)

- **Cartes notées** : vrai ou faux, mot manquant et épeler rejoignent les cartes de révision, à la place d'une partie
  des cartes actuelles, selon le niveau du mot. Niveaux 1 et 2 : reconnaître ou vrai ou faux. Niveau 3 : écouter, ou
  mot manquant pour une phrase. Niveaux 4 et 5 : traduire, ou épeler pour un mot court. Elles comptent pour la
  révision comme les cartes actuelles.
- **Jeux non notés** : relier et paires cachées ne changent jamais le niveau d'un mot. La séance du jour se termine
  par un « jeu du jour », en alternant les deux, avec des mots déjà vus ; il faut au moins cinq mots appris pour
  « Relier » et quatre pour les paires.
- **Petites conversations** : non notées. Chacune s'ouvre quand la leçon qui lui correspond est faite (la troisième
  et la cinquième de chaque thème). Elle est proposée à la fin de cette leçon, puis reste accessible dans le
  parcours, à sa place entre les leçons.
- **Découverte progressive** : les nouveaux exercices n'arrivent pas tous le premier jour. Ordre d'apparition :
  vrai ou faux dès le début ; paires cachées à partir de 8 mots appris ; relier à partir de 12 ; mot manquant dès la
  première phrase à réviser ; épeler à partir du niveau 4 d'un mot ; la première conversation à la fin de la leçon 3.
  La première fois, un court écran « Nouveau jeu » montre le principe en une phrase et une image.
- **Durée** : la séance du jour garde ses limites (8 révisions, 4 nouveautés, environ 16 cartes) ; le jeu du jour
  s'ajoute à la fin et dure moins d'une minute.

## Approches envisagées

1. **Les nouveaux exercices entrent dans le système de cartes existant. Retenue.** Chaque exercice est un type de
   carte de plus (cartes notées) ou une carte spéciale non notée (jeux, conversations). Le déroulé, l'enregistrement
   et les garde-fous déjà en place servent tels quels.
2. **Un écran « Jeux » séparé**, à ouvrir depuis la barre d'onglets. Écartée comme seule entrée : elle ne les
   trouverait pas, et la séance du jour resterait monotone. Les conversations gardent toutefois leur place visible
   dans le parcours.
3. **Remplacer les cartes actuelles.** Écartée : découvrir, écouter et dire restent la base.

## Technique (choix du concepteur)

- `CardType` gagne `truefalse`, `gap`, `spell`, `match`, `memory`, `dialogue`. Les cartes de jeu et de conversation
  portent leurs propres données (liste de paires, conversation) ; elles ne produisent pas de résultat noté.
- La rotation utilise le module officiel `@capacitor/screen-orientation` : verrou à l'horizontale à l'entrée dans
  « Relier », retour à la verticale à la sortie, y compris par la croix, le bouton retour ou la mise en
  arrière-plan. Dans un navigateur (développement), l'exercice s'affiche simplement dans la largeur disponible.
  L'activité Android n'est plus bloquée en portrait dans le manifeste ; c'est l'appli qui impose la verticale
  partout ailleurs.
- Le trait de « Relier » est dessiné en SVG par-dessus les deux colonnes et suit le doigt (événements de pointeur).
- Mot manquant : le mot retiré est choisi automatiquement parmi les mots de la phrase qui sont aussi des éléments
  du programme ; une phrase sans mot de ce genre ne reçoit jamais cette carte. Pas de contenu à écrire.
- Conversations : un fichier de données par thème dans `src/content/dialogues/`, avec un test de contenu (mots déjà
  appris au moment où la conversation s'ouvre, une seule bonne réplique, pas de tiret long).
- La progression enregistre quels « Nouveau jeu » ont déjà été montrés et quelles conversations ont été faites ;
  les anciennes sauvegardes sont acceptées.

## Vérification

- Tests de logique pour chaque exercice (tirage, correction, cas limites : mot à deux lettres, phrase sans mot
  utilisable, moins de mots appris que nécessaire).
- Tests de séance : les jeux ne changent aucun niveau ; la séance ne dépasse pas ses limites ; passer un jeu ne
  bloque rien.
- Chaque exercice essayé à l'écran dans les deux thèmes, à 320 px avec le texte très grand, et « Relier » en
  largeur.
- Essai sur un vrai téléphone par le demandeur : la rotation de « Relier » et le tracé au doigt ne peuvent pas être
  jugés autrement.

## Laissé au constructeur

- Le dessin exact de chaque exercice dans le style de la refonte, les petites animations (retournement des cartes,
  trait qui s'efface), le texte des écrans « Nouveau jeu ».

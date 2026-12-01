# Nouveaux exercices Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter six exercices à English-app : vrai ou faux, mot manquant, épeler (cartes notées), paires cachées et
relier (jeux non notés, relier à l'horizontale), petites conversations (situations non notées).

**Architecture:** Les trois cartes notées et les deux jeux sont de nouveaux types de carte dans le système existant
(`planDaily`, `runner`, `applySession`, écran de séance). Les conversations sont un contenu à part
(`src/content/dialogues`) joué sur son propre écran, ouvert depuis l'écran de fin et le parcours. La rotation passe
par un petit module de `src/platform`.

**Tech Stack:** TypeScript, Vite, Vitest + happy-dom, Capacitor 9, `@capacitor/screen-orientation`.

**Spec:** `docs/superpowers/specs/2026-12-01-nouveaux-exercices-design.md` ; style : celui de la refonte
(`docs/superpowers/specs/2026-12-01-refonte-visuelle-design.md`), variables CSS et classes de `src/ui/styles.css`.

## Global Constraints

- Interface en français, mots simples, aucun mot technique, aucun tiret long ; espace insécable avant `? ! :` ; tous
  les textes visibles dans `src/ui/texts.ts` ; aucune couleur en dur hors des deux blocs de thème de `styles.css` ;
  icônes par `icon()`, pas d'émoji.
- Texte courant d'au moins `1rem`, boutons et zones à toucher d'au moins 56 px (tuiles de lettres et cartes des
  paires : au moins 48 px), contrastes tenus dans les deux thèmes.
- Jamais de reproche : pas de chronomètre, de score, de vies ; une erreur dans un jeu ne produit aucun message
  négatif. Chaque nouvel exercice a un bouton « Passer » sans pénalité.
- Les jeux (`match`, `memory`) et les conversations ne changent jamais le niveau d'un mot.
- La séance du jour garde `MAX_REVIEW = 8`, `MAX_NEW = 4`, `PLANNED_CARDS = 16` ; le jeu du jour s'ajoute après.
- Aucune étape bloquante : voix ou micro absents, rotation refusée, rien ne coince.
- `src/core` sans DOM ni Capacitor ; `src/ui` sans import Capacitor direct ; les éléments existants de `src/content`
  ne changent pas (identifiants gelés).
- Rien de personnel dans le dépôt. Commits en français, terminés par
  `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Sur le PC : aucune fenêtre, pas de tests ni de construction pendant une partie de jeu, jamais Gradle.

## Review Focus

1. **Ancienne sauvegarde sans les nouveaux champs** (`seenIntros`, `dialoguesDone`) : réparée, rien de perdu. Tâche 1.
2. **Trop peu de mots pour un exercice** (jeu avec moins de mots que de paires, phrase sans mot à retirer, mot de une
   ou deux lettres, mot avec apostrophe ou espace à épeler) : l'exercice n'est pas proposé, ou marche. Tâche 1.
3. **Sortie de « Relier » par la croix, le retour, l'arrière-plan** : l'appli revient à la verticale dans tous les
   cas, et rien n'est compté. Tâche 4.
4. **Un jeu qui ferait baisser un mot, ou un écran « Nouveau jeu » qui reviendrait à chaque séance** : niveaux
   inchangés après un jeu ; chaque présentation montrée une seule fois, même si la séance est quittée. Tâches 1, 3.
5. **Deux réponses acceptables** dans vrai ou faux, mot manquant ou une conversation (synonymes, même mot deux fois
   dans la phrase) : une seule réponse juste. Tâches 1 et 2.

---

### Task 1: Logique des nouveaux exercices

**Files:**
- Create: `src/core/exercises.ts`, `tests/core/exercises.test.ts`
- Modify: `src/core/session.ts`, `src/core/runner.ts`, `src/core/apply.ts`, `src/core/progress.ts`, leurs tests

**Interfaces:**
- `CardType` devient `'discover' | 'recognize' | 'listen' | 'translate' | 'order' | 'speak' | 'truefalse' | 'gap' |
  'spell' | 'match' | 'memory'`.
- `Card` gagne deux champs facultatifs : `group?: Item[]` (les éléments d'un jeu) et `gapIndex?: number` (rang du mot
  retiré dans `tokens(item)`).
- `Progress` gagne `seenIntros: string[]` et `dialoguesDone: string[]` (sans doublon, défaut `[]`, réparés).
- Dans `src/core/exercises.ts` (pur) :

```ts
export const UNSCORED: readonly CardType[];                        // discover, speak, match, memory
export const INTRO_TYPES: readonly string[];                       // truefalse, gap, spell, match, memory, dialogue
export function trueFalseCard(item: Item, rng: Rng): Card;         // choices = [français montré] ; juste une fois sur deux
export function isTrueFalseRight(card: Card, saysTrue: boolean): boolean;
export function gapCandidates(item: Item): number[];               // rangs des mots qu'on peut retirer
export function gapCard(item: Item, rng: Rng): Card | null;        // choices = 3 mots, dont le bon ; null si aucun candidat
export function gapAnswer(card: Card): string;                     // le mot attendu, sans ponctuation
export function canSpell(item: Item): boolean;
export function spellCard(item: Item, rng: Rng): Card;             // choices = tuiles de lettres mélangées + 2 en trop
export function spellTarget(item: Item): string[];                 // les lettres attendues, dans l'ordre
export function gameCard(p: Progress, preferred: Item[], dayCount: number, rng: Rng): Card | null;
export const MATCH_PAIRS = 5, MEMORY_PAIRS = 4, MATCH_UNLOCK = 12, MEMORY_UNLOCK = 8;
```

Règles :
- **Vrai ou faux** : le faux français vient d'un autre élément de la même leçon et de même sorte, jamais de même sens
  (mêmes exclusions que `pickChoicesFrom`).
- **Mot manquant** : un mot de la phrase est candidat si, sans sa ponctuation et sans tenir compte de la casse, il est
  égal au `en` d'un élément de sorte `word` du programme, et s'il n'apparaît qu'une fois dans la phrase. Les deux
  autres choix sont des `en` de mots de la même leçon puis du même thème, différents du bon. Le mot attendu garde la
  casse de la phrase.
- **Épeler** : possible si l'élément est de sorte `word`, et si `en` sans espaces ni apostrophes a entre 3 et 10
  lettres et ne contient que des lettres, espaces et apostrophes. Les tuiles sont les lettres en minuscules (espaces
  et apostrophes déjà placés, non proposés), plus 2 lettres absentes du mot.
- **Jeu du jour** (`gameCard`) : `memory` si au moins `MEMORY_UNLOCK` éléments appris, `match` si au moins
  `MATCH_UNLOCK` ; quand les deux sont ouverts, `match` les jours où `dayCount` est impair, `memory` sinon. Les
  éléments du jeu sont de sorte `word`, pris d'abord dans `preferred` (les éléments de la séance) puis au hasard
  parmi les appris, sans deux `fr` ni deux `en` égaux. `null` s'il n'y a pas assez de mots.
- **Dans `planDaily`** (séance du jour et révision libre) : la carte d'une révision est tirée selon le niveau :
  niveaux 1 et 2, `recognize` ou `truefalse` (une chance sur deux) ; niveau 3, `listen`, ou `gap` pour une phrase
  qui a un candidat (sinon `order`) ; niveaux 4 et 5, `translate`, ou `spell` une fois sur deux quand `canSpell`,
  ou `order` pour une phrase. Après toutes les cartes, la carte de `gameCard` s'il y en a une. `planLesson` ne
  change pas, sauf le jeu du jour en moins (pas de jeu dans une leçon entière). `previewDaily` ne change pas.
- **`runner`** : `match` et `memory` ne sont jamais remises ; `answer` les enregistre toujours comme réussies.
  `truefalse`, `gap`, `spell` se comportent comme `recognize` (remise une fois si ratée, plafond compris).
- **`applySession`** : les types de `UNSCORED` ne comptent jamais ; les trois nouvelles cartes notées comptent comme
  les autres.
- `withoutListen` (voix absente) : inchangé pour `listen` ; rien à faire pour les nouveaux types.

- [ ] **Step 1 : Tests qui échouent**, génériques sur le contenu : pour CHAQUE élément du programme, `trueFalseCard`
  donne un français qui est soit le sien soit celui d'un autre sens, et `isTrueFalseRight` concorde ; pour chaque
  phrase, `gapCard` est `null` ou donne 3 choix distincts dont exactement un rend la phrase d'origine ; pour chaque
  mot `canSpell`, les tuiles contiennent toutes les lettres attendues et exactement 2 de plus ; `gameCard` rend
  `null` sous les seuils, le bon type selon `dayCount`, des paires sans doublon ; `planDaily` : types possibles par
  niveau, jeu en dernière position, limites de séance inchangées hors jeu ; un jeu ne change aucun niveau dans
  `applySession` ; `repair` accepte une sauvegarde sans les deux nouveaux champs. Les tests existants sont adaptés
  là où le type d'une carte de révision n'est plus unique (ils vérifient l'appartenance à l'ensemble permis).
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts.
- [ ] **Step 5 :** Commit « Logique des nouveaux exercices ».

---

### Task 2: Les douze conversations

**Files:**
- Create: `src/content/dialogues/types.ts`, `src/content/dialogues/d1.ts` à `d6.ts` (un par thème),
  `src/content/dialogues/index.ts`, `tests/content/dialogues.test.ts`

**Interfaces:**

```ts
export interface DialogueTurn { who: 'other' | 'you'; en: string; fr: string; wrong?: [string, string] }
// who 'you' : en est la bonne réplique, wrong ses deux mauvaises répliques (en anglais) ; who 'other' : pas de wrong
export interface Dialogue { id: string; themeId: string; afterLesson: string; title: string; place: string; turns: DialogueTurn[] }
export const DIALOGUES: Dialogue[];
export function dialoguesAfter(lessonId: string): Dialogue[];
export function findDialogue(id: string): Dialogue | undefined;
```

- Identifiants `t1-d1`, `t1-d2`, … `t6-d2` ; `afterLesson` vaut la leçon 3 du thème pour `d1`, la leçon 5 pour `d2`.
- 4 à 6 répliques, qui commencent par l'autre personne et alternent ; 2 ou 3 répliques « you ».
- Toutes les répliques (bonnes et mauvaises) n'emploient que des mots enseignés jusqu'à `afterLesson` comprise, plus
  les petits mots outils. Les mauvaises répliques sont de l'anglais correct mais hors de propos dans la situation,
  jamais acceptables. `title` et `place` en français (« Au café », « Commander un thé »).

- [ ] **Step 1 : Test de contenu qui échoue** : 12 conversations, 2 par thème, identifiants et `afterLesson`
  conformes, alternance et nombres de répliques, `wrong` présent seulement et toujours sur « you », trois répliques
  distinctes par tour, pas de tiret long, pas d'espace double, champs non vides.
- [ ] **Step 2 :** échec. **Step 3 :** écrire les six fichiers (un rédacteur par fichier possible), puis l'index.
- [ ] **Step 4 : Relecture par un relecteur neuf** : anglais naturel, français exact, mauvaises répliques vraiment
  fausses dans la situation, vocabulaire déjà appris. Corrections.
- [ ] **Step 5 :** `npm test` vert. Commit « Douze petites conversations ».

---

### Task 3: Cartes vrai ou faux, mot manquant, épeler, et écran « Nouveau jeu »

**Files:**
- Create: `src/ui/cards/truefalse.ts`, `src/ui/cards/gap.ts`, `src/ui/cards/spell.ts`, `src/ui/cards/intro.ts`,
  `tests/ui/new-cards.test.ts`
- Modify: `src/ui/screens/session.ts`, `src/ui/texts.ts`, `src/ui/styles.css`, `src/ui/icons.ts`

- Chaque carte garde la signature `render(app, root, card, onAnswer, onNext)` et le bandeau de retour commun.
- **Vrai ou faux** : surtitre « Vrai ou faux ? », l'anglais en grand (dit à l'arrivée), « veut dire » et le français
  montré, deux gros boutons « Vrai » et « Faux ». Après la réponse, la bonne traduction est rappelée.
- **Mot manquant** : la phrase avec un trou bien visible, la traduction française en dessous, trois mots ; après la
  réponse la phrase complète est affichée et dite.
- **Épeler** : le français, le mot dit à l'arrivée et un bouton pour réécouter ; des cases pour les lettres (espaces
  et apostrophes déjà en place) ; les tuiles en dessous ; un appui pose la lettre dans la première case libre, un
  appui sur une case remplie la rend ; « Valider » actif quand toutes les cases sont remplies.
- **« Nouveau jeu »** (`intro.ts`) : avant la première carte d'un type de `INTRO_TYPES` absent de
  `progress.seenIntros`, l'écran de séance affiche une présentation (surtitre « Nouveau jeu », nom du jeu, une
  phrase d'explication, un petit dessin en SVG, bouton « J'ai compris »). Le type est alors ajouté à `seenIntros`
  dans la base de la séance et enregistré tout de suite, pour ne jamais revenir même si la séance est quittée. La
  présentation ne compte pas comme une carte.
- Chacune des trois cartes a un lien discret « Passer » qui enregistre la carte comme non notée et passe à la
  suivante sans rien changer au niveau (le résultat n'est pas ajouté).

- [ ] **Step 1 : Tests qui échouent** : chaque carte, réponse juste et réponse fausse ; épeler : pose, retrait,
  validation ; présentation montrée une fois, enregistrée immédiatement, absente à la séance suivante ; « Passer »
  ne produit aucun résultat ; double appui compté une fois ; tests existants de la séance intacts.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts.
- [ ] **Step 5 :** Commit « Vrai ou faux, mot manquant, épeler ».

---

### Task 4: Jeux « Paires cachées » et « Relier »

**Files:**
- Create: `src/platform/orientation.ts`, `src/ui/cards/memory.ts`, `src/ui/cards/match.ts`, `tests/ui/games.test.ts`
- Modify: `src/ui/screens/session.ts`, `src/ui/app.ts`, `src/ui/texts.ts`, `src/ui/styles.css`, `package.json`,
  `android/app/src/main/AndroidManifest.xml`

- `src/platform/orientation.ts` : `lockLandscape(): Promise<void>` et `lockPortrait(): Promise<void>`, qui ne
  rejettent jamais et ne font rien hors du téléphone ; module `@capacitor/screen-orientation` (même version majeure
  que Capacitor). Le manifeste ne force plus le portrait ; `startApp` appelle `lockPortrait()`.
- **Paires cachées** : grille de 8 cartes (2 colonnes de 4, ou 4 de 2 selon la place), dos uni ; un appui retourne ;
  deux cartes qui vont ensemble restent visibles et passent en « juste » ; sinon elles se retournent après 1,2 s ;
  pas plus de deux cartes retournées en attente ; l'anglais est dit quand sa carte se retourne. Fin : bandeau de
  bravo et « Suivant ». Lien « Passer ce jeu » toujours présent.
- **Relier** : d'abord un écran « Tourne ton téléphone » (dessin d'un téléphone qui pivote, bouton « C'est fait »,
  lien « Passer ce jeu ») ; au bouton, `lockLandscape()` puis le jeu. Deux colonnes, anglais à gauche, français à
  droite, mélangés, chaque mot avec un gros point. Tracer du doigt d'un point à l'autre (événements de pointeur, le
  trait suit le doigt dans un SVG posé par-dessus), ou toucher un mot puis l'autre. Bonne liaison : trait vert qui
  reste, les deux mots inactifs. Mauvaise : le trait s'efface en 400 ms, aucun message. Toucher un mot anglais le
  fait entendre. Fin : bravo et « Suivant ». À la sortie de la carte par n'importe quel chemin (suivant, passer,
  croix, retour du téléphone, arrière-plan, fin de séance) : `lockPortrait()`. En-tête de séance compact pendant ce
  jeu. Le jeu doit tenir sans défilement sur 640 × 360 px avec le texte « très grand » (réduire à 4 paires si la
  hauteur manque).
- Les deux jeux appellent `onAnswer(true)` à la fin ou au « Passer ».

- [ ] **Step 1 : Tests qui échouent** : paires : retournement, paire juste, paire fausse qui se retourne (minuteries
  simulées), troisième appui ignoré pendant l'attente, fin ; relier : appui-appui juste et faux, tracé par
  événements de pointeur, fin ; `lockLandscape` appelé à l'entrée et `lockPortrait` à chaque chemin de sortie
  (module d'orientation simulé) ; aucun niveau changé après un jeu ; « Passer ce jeu ».
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build`, `npx cap sync android`.
- [ ] **Step 5 :** Commit « Paires cachées et Relier ».

---

### Task 5: Écran de conversation, écran de fin et parcours

**Files:**
- Create: `src/ui/screens/dialogue.ts`, `tests/ui/dialogue.test.ts`
- Modify: `src/ui/app.ts` (écran `{ name: 'dialogue'; id: string }`), `src/ui/screens/done.ts`,
  `src/ui/screens/more.ts`, `src/ui/texts.ts`, `src/ui/styles.css`, `README.md`

- **Écran de conversation** : titre et lieu ; les répliques apparaissent une à une comme des bulles (l'autre à
  gauche, elle à droite), chaque réplique de l'autre est dite, avec sa traduction dessous ; à son tour, trois
  répliques en anglais à choisir (un appui la fait entendre, « Valider » la choisit) ; la bonne s'ajoute comme bulle
  avec sa traduction et on continue ; une mauvaise est signalée d'un mot neutre et retirée des choix, elle réessaie.
  Fin : bravo, bouton vers l'accueil ; `dialoguesDone` reçoit l'identifiant. Croix en haut pour quitter (rien
  d'enregistré). Pas de barre d'onglets. Présentation « Nouveau jeu » la première fois (`dialogue`).
- **Écran de fin** : quand la séance vient de finir une leçon qui ouvre une conversation pas encore faite, un bouton
  « Une petite conversation » s'ajoute au-dessus des autres.
- **Parcours** : après les leçons 3 et 5 de chaque thème, une ligne « Conversation » avec son titre : « Bientôt »
  tant que la leçon n'est pas faite, bouton « Jouer » ensuite, coche et « Rejouer » une fois faite.
- README : la liste des exercices mise à jour.

- [ ] **Step 1 : Tests qui échouent** : déroulé complet d'une conversation, mauvaise réplique puis bonne,
  enregistrement dans `dialoguesDone`, croix sans enregistrement ; bouton de l'écran de fin présent seulement dans
  le bon cas ; états du parcours.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts.
- [ ] **Step 5 :** Commit « Petites conversations ».

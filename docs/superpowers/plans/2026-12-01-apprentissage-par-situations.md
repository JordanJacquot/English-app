# Apprentissage par situations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire d'English-app une appli où l'on apprend par situations, avec des exercices variés dès la première
séance, trois nouveaux exercices (comprendre à l'oreille, fabriquer la phrase, répondre) et un écran « Progrès ».

**Architecture:** Le moteur de révision à cinq niveaux, les cartes, la séance et la sauvegarde restent. Le contenu
gagne une scène par leçon et des phrases modèles. La composition d'une séance est réécrite autour de la leçon en
cours (scène, mots clés, entraînement varié, jeu). La progression enregistre en plus ce qui résiste et les réussites
par compétence, pour alimenter l'écran « Progrès » et adapter les séances.

**Tech Stack:** TypeScript, Vite, Vitest + happy-dom, Capacitor 9. Aucun nouveau module.

**Spec:** `docs/superpowers/specs/2026-12-01-apprentissage-par-situations-design.md` (les conceptions précédentes
restent valables pour tout ce qu'elle ne change pas).

## Global Constraints

- Interface en français, mots simples, aucun mot technique, aucun tiret long ; espace insécable avant `? ! :` ; tous
  les textes visibles dans `src/ui/texts.ts` ; aucune couleur en dur hors des deux blocs de thème ; icônes par
  `icon()`, pas d'émoji ; contrastes déclarés dans le test des thèmes.
- Texte courant d'au moins `1rem` (exceptions existantes : libellés d'onglets, mots des cartes de jeu), zones à
  toucher d'au moins 48 px, boutons d'au moins 56 px ; rien à toucher à moins de 96 px du bas sur les écrans sans
  barre d'onglets.
- Jamais de reproche : ni note, ni pourcentage d'échec, ni rouge, ni chronomètre, ni vies. Aucune étape bloquante :
  chaque exercice a une sortie sans pénalité.
- Variété : dans une séance du jour d'au moins 10 cartes, au moins 5 sortes de cartes différentes, et jamais deux
  cartes de même sorte à la suite (hors cartes « découvrir » regroupées).
- Séance du jour : au plus 24 cartes, plus un jeu.
- Après une bonne réponse la suite vient seule ; « Suivant » ne reste que là où il faut lire (règles existantes).
- Sans voix anglaise, tout exercice d'écoute est remplacé par une version écrite ou retiré, jamais laissé injouable.
- `src/core` sans DOM ni Capacitor ; `src/ui` sans import Capacitor direct ; identifiants existants du contenu gelés.
- Une ancienne sauvegarde (toutes versions d'essai) s'ouvre sans perte.
- Rien de personnel dans le dépôt. Commits en français, terminés par
  `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Sur le PC : aucune fenêtre, pas de tests ni de construction pendant une partie de jeu, jamais Gradle.

## Review Focus

1. **Un exercice qui reste invisible** : chaque sorte de carte apparaît dans les trois premières séances d'une
   progression vide (hors « dire » si le micro est coupé). Simulation en tâche 3.
2. **Deux réponses acceptables** dans comprendre à l'oreille, fabriquer ou répondre (morceaux de même sens, mot en
   trop qui convient aussi). Tâches 1 et 2.
3. **Phrase modèle avec un mot pas encore appris** au moment où elle est proposée. Tâches 1 et 3.
4. **Séance trop longue ou monotone** après une longue absence ou quand tout le programme est fini. Tâche 3.
5. **Ancienne sauvegarde** sans les nouveaux champs, ou leçon à moitié faite avant la mise à jour : rien de perdu,
   la scène de la leçon en cours est proposée une fois. Tâches 2 et 3.

---

### Task 1: Contenu : une scène par leçon et des phrases modèles

**Files:**
- Create: `src/content/patterns/types.ts`, `src/content/patterns/p1.ts` à `p6.ts`, `src/content/patterns/index.ts`,
  `src/content/dialogues/s1.ts` à `s6.ts` (les 18 nouvelles scènes, 3 par thème), `tests/content/patterns.test.ts`
- Modify: `src/content/dialogues/index.ts`, `tests/content/dialogues.test.ts`

**Interfaces:**

```ts
// src/content/patterns/types.ts
export interface PatternFiller { en: string; fr: string }
export interface Pattern { id: string; lessonId: string; en: string; fr: string; fillers: PatternFiller[] }
// en et fr contiennent chacun exactement une fois « {x} »

// src/content/patterns/index.ts
export const PATTERNS: Pattern[];                                   // dans l'ordre du programme
export function patternsOf(lessonId: string): Pattern[];
export function sentence(p: Pattern, f: PatternFiller): { en: string; fr: string };

// src/content/dialogues/index.ts (complété)
export function sceneOf(lessonId: string): Dialogue | undefined;   // la scène de cette leçon
```

- Scènes : chaque leçon a exactement une scène. Les 12 conversations existantes restent telles quelles
  (identifiants `tN-d1` pour la leçon 3, `tN-d2` pour la leçon 5). Les 18 nouvelles ont les identifiants
  `tN-s1`, `tN-s2`, `tN-s4` et `afterLesson` = `tN-l1`, `tN-l2`, `tN-l4`. Mêmes règles que les conversations
  existantes ; une scène n'emploie que les mots appris jusqu'à sa leçon comprise.
- Phrases modèles : identifiants `tN-lK-pM`. Chaque leçon en a 1 ou 2 (au moins 30 en tout, au moins une par
  leçon), chacune avec 3 à 5 morceaux. La phrase complète fait 3 à 7 mots. Tous les mots (phrase et morceaux) sont
  appris à la fin de la leçon `lessonId`. Deux morceaux d'un même modèle n'ont jamais le même sens ni la même
  traduction. Aucune phrase obtenue n'est identique à un élément déjà enseigné tel quel dans plus de la moitié de
  ses morceaux (le but est de fabriquer du neuf).

- [ ] **Step 1 : Tests de contenu qui échouent** : une scène par leçon exactement ; règles de forme des scènes ;
  modèles : `{x}` une fois de chaque côté, 3 à 5 morceaux distincts en anglais et en français, phrases de 3 à 7
  mots, identifiants uniques, `lessonId` existant, au moins un modèle par leçon, pas de tiret long ni d'espace
  double.
- [ ] **Step 2 :** échec. **Step 3 :** écrire le contenu (un rédacteur par thème), puis les index.
- [ ] **Step 4 : Relecture par un relecteur neuf** (anglais naturel, français exact, vocabulaire appris au bon
  moment, une seule bonne réponse). Corrections.
- [ ] **Step 5 :** `npm test` vert. Commit « Une scène par leçon et des phrases modèles ».

---

### Task 2: Progression enrichie et nouveaux exercices (logique)

**Files:**
- Modify: `src/core/srs.ts`, `src/core/progress.ts`, `src/core/apply.ts`, `src/core/exercises.ts`,
  `src/core/session.ts` (types seulement), `src/core/runner.ts`, leurs tests
- Create: `src/core/skills.ts`, `tests/core/skills.test.ts`

**Interfaces:**

```ts
// CardType gagne 'scene' | 'hear' | 'build' | 'reply'
// Card gagne : sentence?: { en: string; fr: string } ; dialogueId?: string ; turn?: number

// ItemState gagne : misses: number (0 par défaut) ; last: CardType | null (null par défaut)
// Progress gagne : scenesHeard: string[] ; skills: Record<Skill, string>
export type Skill = 'ecoute' | 'lecture' | 'ecriture' | 'parole';
export const SKILL_OF: Partial<Record<CardType, Skill>>;
// ecoute : listen, hear, reply ; lecture : recognize, truefalse, gap ; ecriture : translate, order, build, spell ;
// parole : speak
export const SKILL_WINDOW = 40;
export function recordSkill(history: string, right: boolean): string;   // suite de '1' et '0', au plus 40
export function skillLevel(history: string): 0 | 1 | 2 | 3 | 4 | 5;    // 0 = pas encore essayé (moins de 4 essais)
export function isDifficult(s: ItemState): boolean;                     // misses >= 2

export function hearCard(p: Pattern, rng: Rng): Card;      // sentence = une phrase du modèle ; choices = 3 français
export function buildCard(p: Pattern, rng: Rng): Card;     // sentence ; choices = étiquettes anglaises mélangées + 2 en trop
export function buildTarget(card: Card): string[];         // les étiquettes attendues, dans l'ordre
export function isBuildRight(card: Card, chosen: string[]): boolean;
export function replyCard(d: Dialogue, turn: number, rng: Rng): Card;   // choices = les 3 répliques mélangées
export function replyRight(card: Card): string;
export function sceneCard(d: Dialogue): Card;
```

Règles :
- Les cartes `scene`, `hear`, `build`, `reply` ont pour `item` un élément fabriqué (identifiant du modèle ou de la
  scène, `kind: 'phrase'`) qui n'existe pas dans le programme : `applySession` ne lui donne jamais de niveau.
- `hearCard` : les deux mauvaises traductions sont les phrases françaises obtenues avec deux autres morceaux du même
  modèle. `buildCard` : les 2 étiquettes en trop viennent d'un autre morceau du même modèle ou d'un mot de la même
  leçon, jamais un mot qui rendrait une autre phrase juste ; `isBuildRight` compare sans casse ni ponctuation
  finale. `replyCard` : la bonne réplique et les deux mauvaises du tour `you` choisi ; la réplique de l'autre
  personne qui précède est `card.sentence`.
- `applySession` : pour chaque résultat noté d'un mot du programme, `misses` augmente de 1 sur une erreur et baisse
  de 1 (jamais sous 0) sur une réussite ; `last` reçoit le type de la dernière carte notée du mot ; chaque résultat
  d'un type de `SKILL_OF` est ajouté à l'historique de sa compétence (y compris `hear`, `build`, `reply`, et
  `speak` selon qu'elle a été comprise). Une carte `scene` terminée ajoute son identifiant à `scenesHeard`.
  Toujours calculé depuis `base`, sans rien compter deux fois.
- `runner` : `scene` se comporte comme `discover` (jamais notée, jamais remise) ; `hear`, `build`, `reply` sont
  remises une fois si ratées, comme les autres.
- `repair` complète une ancienne sauvegarde : `misses: 0`, `last: null`, `scenesHeard: []`, historiques vides.
  `scenesHeard` reçoit d'office la scène de toute leçon déjà dans `lessonsDone` (elle ne sera pas imposée après
  coup).
- `ENABLED_TYPES` et le mécanisme d'activation par étapes disparaissent : tous les types sont actifs. Le test des
  anciens plans enregistrés est supprimé avec lui.

- [ ] **Step 1 : Tests qui échouent**, génériques sur le contenu : pour chaque modèle, `hearCard` donne 3 français
  distincts dont le bon ; `buildCard` donne toutes les étiquettes attendues plus 2, et aucune autre combinaison des
  étiquettes proposées ne forme une phrase d'un autre morceau du modèle ; `replyCard` pour chaque tour `you` de
  chaque scène ; historiques de compétence (fenêtre de 40, niveaux) ; `misses` et `last` ; scène écoutée ;
  idempotence de `applySession` ; anciennes sauvegardes des trois versions d'essai.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts.
- [ ] **Step 5 :** Commit « Progression enrichie et logique des nouveaux exercices ».

---

### Task 3: Composer les séances autour des situations

**Files:**
- Modify: `src/core/session.ts`, `tests/core/session.test.ts`
- Create: `tests/core/simulation.test.ts`

**Interfaces** (signatures conservées) : `planDaily(p, today, rng)`, `planLesson(p, lessonId, rng)`,
`previewDaily(p, today)`, `withoutListen(plan, rng)`, plus
`planDifficult(p, rng): SessionPlan` (les mots à revoir encore, au plus 10, `kind: 'review'`, notée).

Composition de `planDaily` :
1. **Échauffement** : au plus 6 mots à revoir (ceux qui résistent d'abord, puis les plus anciens), une carte chacun.
2. **La leçon en cours** : la carte `scene` si sa scène n'est pas dans `scenesHeard` ; jusqu'à 4 nouveautés
   (`discover` regroupées), puis un premier exercice pour chacune ; puis un second exercice pour les éléments de la
   leçon vus aujourd'hui ou avant.
3. **Comprendre et fabriquer** : une carte `hear` et une carte `build` tirées d'un modèle dont tous les mots sont
   appris (leçon faite, ou leçon en cours une fois tous ses éléments vus) ; une carte `reply` tirée d'une scène déjà
   rejouée ou écoutée d'une leçon faite. Absentes tant que rien n'est disponible.
4. **Dire** : au plus 2 cartes `speak` si le réglage le permet.
5. **Jeu** : une carte de jeu dès que 4 mots au moins sont vus (ceux du jour compris), en alternant paires et relier
   d'un jour à l'autre ; relier demande 5 mots.
- **Choix de l'exercice** pour un mot : parmi ce qui est possible pour lui (mot : reconnaître, vrai ou faux,
  écouter, traduire, épeler s'il a déjà été vu une fois ; phrase : reconnaître, écouter, mot manquant, remettre dans
  l'ordre, traduire), en écartant son dernier exercice (`last`), en préférant les types pas encore présents dans la
  séance ; un mot qui résiste reçoit un exercice guidé (reconnaître, vrai ou faux) ; un mot de niveau 3 ou plus un
  exercice de production (traduire, épeler, remettre dans l'ordre) quand c'est possible.
- **Ordre** : les blocs ci-dessus, puis un réarrangement à l'intérieur des blocs 1 à 3 pour qu'il n'y ait jamais
  deux cartes de même sorte à la suite ; le jeu reste en dernier.
- **Bornes** : au plus 24 cartes hors jeu (on réduit d'abord les seconds exercices, puis les nouveautés, jamais
  l'échauffement sous 4 s'il y a des mots dus).
- Programme fini : échauffement, comprendre et fabriquer, répondre, jeu ; non notée seulement s'il n'y a rien de dû.
- `planLesson` : la leçon entière (scène, toutes les nouveautés, entraînement varié, comprendre et fabriquer, jeu),
  sans borne de 24 mais avec les mêmes règles de variété.
- `previewDaily` annonce les mêmes nombres que la séance composée ; `withoutListen` remplace `listen` et `hear` par
  leur version écrite (`recognize` ; `hear` devient une carte `build` ou est retirée), garde `scene` (le texte est
  affiché) et `reply`.

- [ ] **Step 1 : Tests qui échouent** : composition sur une progression vide, au milieu d'une leçon, leçon finie,
  longue absence, programme fini ; bornes ; variété (au moins 5 sortes dès 10 cartes, jamais deux de suite) ;
  `last` respecté ; mots qui résistent ; `previewDaily` ; `planDifficult`.
- [ ] **Step 2 : Simulation** (`tests/core/simulation.test.ts`) : 30 jours, 3 graines, une élève qui répond juste
  85 % du temps, une séance par jour, puis une élève qui en fait trois par jour pendant 7 jours. À vérifier : chaque
  sorte de carte apparaît dans les 3 premières séances (hors `speak` si coupé) ; un jeu dès la première séance et à
  chaque séance ; aucune séance au-dessus de 24 cartes plus le jeu ; jamais deux cartes de même sorte à la suite ;
  aucune phrase modèle proposée avant que ses mots soient appris ; toutes les leçons finissent par être faites ;
  après la fin du programme les séances restent variées (au moins 4 sortes).
- [ ] **Step 3 :** échec. **Step 4 :** écrire. **Step 5 :** `npm test`, `npm run build` verts.
- [ ] **Step 6 :** Commit « Séances composées autour des situations ».

---

### Task 4: Les quatre nouvelles cartes à l'écran

**Files:**
- Create: `src/ui/cards/scene.ts`, `src/ui/cards/hear.ts`, `src/ui/cards/build.ts`, `src/ui/cards/reply.ts`,
  `tests/ui/situation-cards.test.ts`
- Modify: `src/ui/screens/session.ts`, `src/ui/cards/intro.ts`, `src/ui/texts.ts`, `src/ui/styles.css`,
  `tests/helpers/play.ts`

- **Écouter la scène** : surtitre « Écoute la scène », le lieu et le titre ; les répliques apparaissent une à une
  en bulles (l'autre à gauche, elle à droite), chacune dite à son tour (la suivante attend la fin de la précédente,
  au plus 8 s), avec le texte anglais et la traduction ; un bouton « Réécouter » ; « Suivant » quand tout a été dit
  (ou tout de suite si la voix manque). Jamais notée.
- **Comprendre à l'oreille** : surtitre « Qu'est-ce que tu entends ? » ; la phrase est dite à l'arrivée, sans texte ;
  bouton rond pour réécouter et bouton lent ; trois phrases françaises ; un appui répond ; après la réponse la
  phrase anglaise s'affiche.
- **Fabriquer la phrase** : surtitre « Dis-le en anglais » ; la phrase française en grand ; une zone de réponse et
  des étiquettes de mots (celles attendues et 2 en trop) ; un appui pose l'étiquette, un appui sur une étiquette
  posée la rend ; « Valider » actif dès qu'une étiquette est posée ; après la réponse la phrase anglaise est
  affichée et dite. Mêmes classes et mêmes gestes que « remettre dans l'ordre ».
- **Répondre** : surtitre « Que réponds-tu ? » ; la réplique de l'autre personne en bulle, dite à l'arrivée, avec sa
  traduction ; trois réponses en anglais (un appui la fait entendre, « Valider » la choisit) ; après la réponse, la
  traduction de la bonne réponse.
- Les trois cartes notées suivent les règles communes : passage automatique après une bonne réponse, « Suivant »
  sous la carte après une erreur, lien « Passer », double appui compté une fois.
- Présentations « Nouveau jeu » pour `hear`, `build`, `reply` (pas pour `scene`).

- [ ] **Step 1 : Tests qui échouent** : chaque carte, réponse juste et fausse ; scène : enchaînement des répliques
  avec minuteries simulées, voix muette, sortie en cours ; fabriquer : pose, retrait, validation, casse ; une
  séance du jour entière jouée par l'aide de test.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts.
- [ ] **Step 5 :** Commit « Écouter la scène, comprendre, fabriquer, répondre ».

---

### Task 5: Écran « Progrès », accueil, parcours

**Files:**
- Create: `src/ui/screens/progress.ts`, `tests/ui/progress.test.ts`
- Modify: `src/ui/app.ts`, `src/ui/tabs.ts`, `src/ui/screens/words.ts` (repris dans Progrès), `src/ui/screens/home.ts`,
  `src/ui/screens/more.ts`, `src/ui/screens/done.ts`, `src/ui/texts.ts`, `src/ui/styles.css`, `README.md`

- L'onglet « Mes mots » devient « Progrès » (icône de courbe). L'écran montre, dans cet ordre :
  **Où j'en suis** (trois tuiles : mots bien retenus = niveau 4 ou plus, en cours, à revoir encore = `isDifficult` ;
  et « N situations jouées sur M ») ; **Mes points forts** (quatre lignes : comprendre à l'oreille, comprendre à
  l'écrit, écrire, parler, chacune avec une jauge à 5 crans d'après `skillLevel` et un mot simple : « Pas encore
  essayé », « Ça commence », « Ça vient », « Bien », « Très bien », « Excellent ») ; **Mes mots à revoir encore**
  (la liste, et un bouton « Les revoir maintenant » qui lance `planDifficult` ; section absente s'il n'y en a pas) ;
  **Mon mois** (grille du mois en cours, les jours venus marqués, sans compteur de série) ; **Tous mes mots** (la
  liste actuelle). Aucun pourcentage, aucun rouge.
- Accueil : la carte de la séance annonce aussi « une scène à écouter » ou « un jeu » quand la séance en contient,
  en mots simples.
- Parcours : chaque leçon montre sa scène (lieu et titre) ; une leçon faite propose « Refaire » et « Rejouer la
  scène ». Les anciennes lignes « Conversation » séparées disparaissent (la scène fait partie de la leçon).
- Écran de fin : quand la leçon vient d'être finie, il propose de rejouer sa scène (règle existante, étendue à
  toutes les leçons).
- README : la façon d'apprendre et l'écran Progrès, en quelques lignes.

- [ ] **Step 1 : Tests qui échouent** : chaque section de Progrès selon l'état (vide, en cours, avancé) ; jauges ;
  bouton des mots à revoir ; calendrier ; onglet ; annonce de l'accueil ; parcours.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts.
- [ ] **Step 5 :** Commit « Écran Progrès et leçons par situations ».

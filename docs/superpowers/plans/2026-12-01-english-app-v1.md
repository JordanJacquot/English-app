# English-app v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une appli Android en français pour apprendre l'anglais en séances courtes, avec écoute, répétition au micro,
révision automatique et un mode « Aller plus loin » sans limite.

**Architecture:** Une appli web en TypeScript (Vite, DOM direct, sans cadre d'interface) emballée en APK par Capacitor.
La logique (révision, composition et déroulé d'une séance, correction) est du code pur dans `src/core`, sans DOM ni
téléphone. Tout ce qui dépend de l'appareil (voix, micro, stockage) passe par `src/platform`, avec une version
navigateur pour tester sans téléphone. L'APK est fabriqué et signé par GitHub Actions.

**Tech Stack:** Node 24, TypeScript 7, Vite 8, Vitest 5 + happy-dom 21, Capacitor 9 (`@capacitor/core`,
`@capacitor/android`, `@capacitor/preferences` 9), `@capacitor-community/text-to-speech` 8,
`@capacitor-community/speech-recognition` 7, GitHub Actions (Java 21).

**Spec:** `docs/superpowers/specs/2026-12-01-english-app-design.md`

## Global Constraints

- Interface entièrement en français, mots simples, aucun mot technique, aucun mot anglais non traduit.
- Aucun tiret long (ni U+2013 ni U+2014) dans l'interface, le contenu, ni les fichiers du dépôt.
- Dépôt public : rien de personnel (nom, lien de parenté, adresse) dans le code, les textes, les commits. Messages de
  commit en français, terminés par `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Android 9 ou plus (`minSdkVersion 28`), portrait uniquement.
- Texte de base d'au moins 20 px, boutons d'au moins 56 px de haut, fort contraste, couleurs claires et chaleureuses.
- Jamais de reproche : pas de série qui se casse, pas de vies, pas de compte à rebours, pas de rouge agressif, pas de
  son désagréable. Les compteurs ne baissent jamais.
- Aucune étape bloquante : si la voix ou le micro échoue, la séance continue.
- Aucune donnée ne sort du téléphone, hors la voix envoyée au service de reconnaissance du téléphone.
- Sur le PC de développement : aucune fenêtre ne s'ouvre (pas d'émulateur, pas de `powershell.exe` lancé depuis Bash,
  commandes lancées depuis l'outil PowerShell), et pas de tests ni de construction pendant une partie de jeu en cours
  (voir `CLAUDE.md`). Pas de Java ni d'outils Android sur ce PC : tout ce qui touche à Gradle tourne sur GitHub Actions.
- Publier le dépôt sur GitHub, créer la clé de signature et publier une version sont des gestes soumis à l'accord
  explicite du demandeur au moment de les faire (tâches 2 et 13).

## Review Focus

1. **Progression enregistrée illisible ou d'une ancienne forme** (fichier abîmé, champ manquant) : l'appli démarre avec
   une progression vide ou réparée, jamais un écran blanc. Test en tâche 5.
2. **Voix anglaise absente ou `speak` qui échoue** : la carte s'affiche quand même, les boutons restent utilisables, un
   message simple propose « Tester le son ». Test en tâche 9.
3. **Micro refusé, reconnaissance absente ou sans internet** : les cartes Dire sont retirées de la séance sans message
   d'erreur technique, la séance continue. Tests en tâches 7 et 9.
4. **Appli mise en arrière-plan ou fermée en pleine séance** : ce qui est fait est enregistré, rien n'est compté deux
   fois au retour. Tests en tâches 6 et 9.
5. **Retour après une longue absence ou date du téléphone modifiée** (60 jours plus tard, ou date reculée) : au plus 8
   révisions, les plus anciennes d'abord, aucun plantage, aucun compteur qui baisse. Tests en tâches 4 et 6.

Aussi couvert dans les tâches : double appui rapide sur une réponse (tâche 7).

---

## File Structure

```
package.json, tsconfig.json, vite.config.ts, capacitor.config.ts, index.html, .gitattributes, LICENSE, README.md
.github/workflows/ci.yml            tests + construction web à chaque envoi
.github/workflows/release.yml       APK signé, sur étiquette v*
scripts/make-keystore.mjs           fabrique la clé de signature sans Java
android/                            projet Android généré par Capacitor (versionné)
src/main.ts                         point d'entrée
src/content/types.ts                Item, Lesson, Theme
src/content/themes/t1.ts … t6.ts    les leçons, un fichier par thème
src/content/index.ts                THEMES, allLessons(), findLesson()
src/core/dates.ts                   jours au format AAAA-MM-JJ
src/core/srs.ts                     niveaux et délais
src/core/progress.ts                forme de la progression, lecture, écriture, réparation
src/core/choices.ts                 mauvaises réponses
src/core/speech.ts                  comparaison de ce qui est dit
src/core/session.ts                 composition d'une séance
src/core/runner.ts                  déroulé d'une séance
src/core/apply.ts                   report des résultats dans la progression
src/platform/storage.ts             stockage (Capacitor Preferences)
src/platform/voice.ts               interface Voice + createVoice()
src/platform/voice-web.ts           version navigateur
src/platform/voice-native.ts        version Android
src/ui/texts.ts                     tous les textes de l'interface
src/ui/styles.css
src/ui/app.ts                       état global et navigation entre écrans
src/ui/screens/home.ts, session.ts, done.ts, more.ts, words.ts, settings.ts
src/ui/cards/discover.ts, choice.ts, order.ts, speak.ts
tests/**                            même arborescence que src
```

---

### Task 1: Socle du projet

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitattributes`, `LICENSE` (MIT, titulaire
  « English-app contributors »), `src/main.ts`, `src/core/dates.ts`, `tests/core/dates.test.ts`,
  `.github/workflows/ci.yml`
- Modify: `.gitignore` (ajouter `node_modules/`, `dist/`, `android/app/build/`, `android/.gradle/`, `*.keystore`, `*.p12`)

**Interfaces:**
- Produces: scripts npm `dev` (vite), `build` (`tsc --noEmit && vite build`), `test` (`vitest run`). Vitest en
  environnement `happy-dom`.
- Produces, dans `src/core/dates.ts` :
  - `type Day = string` (toujours `AAAA-MM-JJ`, date locale du téléphone)
  - `toDay(d: Date): Day`
  - `addDays(day: Day, n: number): Day`
  - `diffDays(a: Day, b: Day): number` (b moins a)

- [ ] **Step 1 :** Créer le projet. `.gitattributes` contient `* text=auto eol=lf`. `tsconfig` en mode `strict`.
- [ ] **Step 2 : Test qui échoue** dans `tests/core/dates.test.ts` :

```ts
expect(toDay(new Date(2026, 11, 1, 23, 59))).toBe('2026-12-01');   // date locale, pas UTC
expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
expect(addDays('2026-03-28', 2)).toBe('2026-03-30');                // passage à l'heure d'été
expect(diffDays('2026-12-01', '2026-12-09')).toBe(8);
expect(diffDays('2026-12-09', '2026-12-01')).toBe(-8);
```

- [ ] **Step 3 :** `npm test` : échec attendu (fonctions absentes).
- [ ] **Step 4 :** Écrire `dates.ts` (calcul sur année, mois, jour, sans passer par des millisecondes UTC).
- [ ] **Step 5 :** `npm test` puis `npm run build` : tout passe, `dist/` produit.
- [ ] **Step 6 :** `ci.yml` : sur `push` et `pull_request`, Node 24, `npm ci`, `npm test`, `npm run build`.
- [ ] **Step 7 :** Commit « Socle du projet : Vite, TypeScript, tests ».

---

### Task 2: Essai « voix et micro » sur le vrai téléphone

But : savoir, avant d'écrire le reste, si la voix anglaise et la reconnaissance du téléphone visé sont utilisables.

**Files:**
- Create: `capacitor.config.ts`, `src/platform/voice.ts`, `src/platform/voice-web.ts`, `src/platform/voice-native.ts`,
  `tests/platform/voice-web.test.ts`, `scripts/make-keystore.mjs`, `.github/workflows/release.yml`, `android/` (généré)
- Modify: `src/main.ts` (écran d'essai provisoire), `package.json`

**Interfaces:**
- Produces, dans `src/platform/voice.ts` :

```ts
export interface Voice {
  speak(text: string, opts: { slow: boolean }): Promise<void>; // anglais en-US ; vitesse 1.0, ou 0.6 si slow
  stop(): Promise<void>;
  hasEnglishVoice(): Promise<boolean>;
  canListen(): Promise<boolean>;      // reconnaissance disponible ET autorisation accordée (la demande si besoin)
  listen(): Promise<string[]>;        // propositions en-US, la plus probable d'abord ; [] si rien entendu
  openVoiceSetup(): Promise<void>;    // ouvre l'installation des voix du téléphone ; ne fait rien dans un navigateur
}
export function createVoice(): Voice; // natif si Capacitor.isNativePlatform(), sinon navigateur
```

- Règle pour toutes les méthodes : elles ne rejettent jamais. Un échec de `speak` se résout sans rien dire, un échec
  de `listen` rend `[]`, un échec de `canListen` ou `hasEnglishVoice` rend `false`.
- `capacitor.config.ts` : `appId: 'app.english.learn'`, `appName: 'English'`, `webDir: 'dist'`.

- [ ] **Step 1 : Tests qui échouent** pour `voice-web.ts`, avec de faux `speechSynthesis` et
  `webkitSpeechRecognition` injectés dans `globalThis` :
  - `speak('Hello', { slow: true })` crée un énoncé `lang === 'en-US'`, `rate === 0.6` ; `slow: false` donne `1`.
  - `speak` se résout même si `speechSynthesis.speak` lève une exception.
  - `hasEnglishVoice()` rend `false` quand `getVoices()` ne contient aucune voix dont `lang` commence par `en`.
  - `canListen()` rend `false` quand `webkitSpeechRecognition` n'existe pas ; `listen()` rend alors `[]`.
- [ ] **Step 2 :** `npm test` : échec attendu.
- [ ] **Step 3 :** Écrire `voice.ts` et `voice-web.ts`. `npm test` passe.
- [ ] **Step 4 :** Installer Capacitor et les deux modules communautaires, puis `npx cap add android` (cela ne fait
  que copier un modèle, sans Java). Dans `android/` : `minSdkVersion 28`, activité en `portrait`, autorisation
  `RECORD_AUDIO`, et dans le manifeste les `<queries>` pour `android.speech.RecognitionService` et
  `android.intent.action.TTS_SERVICE` (obligatoires depuis Android 11 pour voir ces services).
- [ ] **Step 5 :** Écrire `voice-native.ts` avec les deux modules, en respectant la règle « ne rejette jamais ».
  `openVoiceSetup` appelle `TextToSpeech.openInstall()`. Lire le README de chaque module dans `node_modules` pour les
  noms exacts des appels : ils ont changé entre versions.
- [ ] **Step 6 :** Écran d'essai provisoire dans `main.ts`, en français, gros boutons : « Écouter une phrase »
  (dit « Hello, how are you today? »), « Écouter lentement », « Parler » (affiche ce qui a été compris), et trois
  lignes d'état : voix anglaise trouvée oui ou non, micro disponible oui ou non, nom du moteur de voix si connu.
  Bouton « Installer la voix anglaise » visible seulement si la voix manque.
- [ ] **Step 7 :** Vérifier l'écran dans le navigateur intégré en taille téléphone (`npm run dev`).
- [ ] **Step 8 :** `scripts/make-keystore.mjs <dossier de sortie>` : avec `node-forge` (dépendance de développement),
  fabrique une clé RSA 2048, un certificat autosigné valable 30 ans (`CN=English-app`), et écrit un magasin PKCS12
  `english-app.p12` plus un fichier `mot-de-passe.txt` (mot de passe aléatoire de 32 caractères, alias `english`).
  Refuse d'écrire dans le dépôt et refuse d'écraser un fichier existant.
- [ ] **Step 9 :** `release.yml` : sur étiquette `v*`, Node 24 et Java 21 (temurin), `npm ci`, `npm test`,
  `npm run build`, `npx cap sync android`, `./gradlew assembleRelease`, signature avec les secrets
  `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` (alias `english`), puis création d'une version GitHub avec
  `English-<étiquette>.apk` en pièce jointe. `versionName` vient de l'étiquette, `versionCode` du numéro d'exécution.
  Une étiquette contenant `-essai` donne une version marquée « pré-version ».
- [ ] **Step 10 :** Commit « Essai voix et micro ».
- [ ] **Step 11 : ACCORD DU DEMANDEUR REQUIS.** Lui demander : (a) la création du dépôt public `English-app` sur son
  compte GitHub, en lui signalant l'adresse mail qui apparaîtra dans les commits publics et en proposant de la
  remplacer par l'adresse `noreply` de GitHub avant le premier envoi ; (b) le dossier, hors du dépôt, où ranger la
  clé de signature et sa copie de secours ; (c) la publication de la pré-version `v0.0.1-essai`.
- [ ] **Step 12 :** Après accord : vérifier qu'aucun fichier versionné ne contient d'information personnelle
  (`git grep`), créer le dépôt, envoyer, lancer `make-keystore.mjs` vers le dossier choisi, poser les deux secrets avec
  `gh secret set`, pousser l'étiquette. Vérifier avec `gh run view` que les deux workflows sont au vert et que l'APK
  est bien joint.
- [ ] **Step 13 : POINT D'ARRÊT.** Le demandeur installe l'APK sur le téléphone visé et rapporte : la voix est-elle
  agréable et claire, à vitesse normale et lente ? Le micro comprend-il une phrase simple ? Décision à noter dans la
  spec : voix du téléphone gardée, ou repli vers des sons enregistrés (qui demandera un complément de plan avant la
  tâche 8) ; cartes Dire gardées ou retirées.

---

### Task 3: Forme du contenu et premier thème

**Files:**
- Create: `src/content/types.ts`, `src/content/themes/t1.ts`, `src/content/index.ts`, `tests/content/content.test.ts`

**Interfaces:**
- Produces :

```ts
export type ItemKind = 'word' | 'phrase';
export interface Item { id: string; en: string; fr: string; say: string; kind: ItemKind }
// say = aide à la prononciation écrite à la française, par exemple « fènk you »
export interface Lesson { id: string; themeId: string; title: string; items: Item[] }
export interface Theme { id: string; title: string; lessons: Lesson[] }

export const THEMES: Theme[];                          // dans l'ordre du programme
export function allLessons(): Lesson[];                // à plat, dans l'ordre
export function findItem(id: string): Item | undefined;
export function lessonOf(itemId: string): Lesson | undefined;
export function tokens(item: Item): string[];          // mots de item.en, séparés aux espaces
```

- Identifiants : thème `t1` à `t6`, leçon `t1-l1` à `t6-l5`, élément `t1-l1-hello` (leçon + mot-clé en minuscules,
  lettres, chiffres et tirets simples). Un identifiant publié ne change plus jamais : la progression en dépend.
- Thème 1, « Premiers mots », 5 leçons : « Bonjour et au revoir », « Merci et s'il vous plaît », « Oui, non,
  peut-être », « Moi, toi, nous », « Je ne comprends pas ».

- [ ] **Step 1 : Test de contenu qui échoue**, écrit pour tous les thèmes présents dans `THEMES` :
  - chaque leçon a entre 6 et 8 éléments ; chaque thème a 5 leçons ;
  - tous les identifiants sont uniques et respectent le motif ; `themeId` et le préfixe de l'identifiant concordent ;
  - `en`, `fr`, `say` sont non vides et sans espace en début ou fin ;
  - aucun champ ne contient U+2013 ni U+2014 ;
  - dans une même leçon, pas deux `fr` identiques ni deux `en` identiques (sinon un choix multiple a deux bonnes
    réponses) ;
  - `kind === 'phrase'` si et seulement si `en` contient au moins 3 mots ; une phrase a au plus 7 mots ;
  - `tokens({ en: "I don't understand." })` rend `['I', "don't", 'understand.']`.
- [ ] **Step 2 :** `npm test` : échec attendu.
- [ ] **Step 3 :** Écrire les types, `index.ts`, et le thème 1 : mots d'abord, petites phrases ensuite, anglais simple
  et courant. Une phrase n'emploie que des mots déjà vus dans cette leçon ou les précédentes, sauf mots outils.
- [ ] **Step 4 :** `npm test` passe.
- [ ] **Step 5 :** Commit « Forme du contenu et thème Premiers mots ».

---

### Task 4: Révision automatique

**Files:**
- Create: `src/core/srs.ts`, `tests/core/srs.test.ts`

**Interfaces:**
- Consumes: `Day`, `addDays` (tâche 1).
- Produces :

```ts
export interface ItemState { level: 1 | 2 | 3 | 4 | 5; due: Day; known: boolean }
export const INTERVALS = [1, 2, 4, 8, 16] as const;   // délai en jours pour les niveaux 1 à 5
export const KNOWN_INTERVAL = 30;
export function firstSeen(today: Day): ItemState;      // niveau 1, à revoir demain
export function review(s: ItemState, correct: boolean, today: Day): ItemState;
export function isDue(s: ItemState, today: Day): boolean;   // due <= today
```

- [ ] **Step 1 : Tests qui échouent** :

```ts
const d = '2026-12-01';
expect(firstSeen(d)).toEqual({ level: 1, due: '2026-12-02', known: false });
expect(review({ level: 1, due: d, known: false }, true, d)).toEqual({ level: 2, due: '2026-12-03', known: false });
expect(review({ level: 4, due: d, known: false }, true, d)).toEqual({ level: 5, due: '2026-12-17', known: false });
expect(review({ level: 5, due: d, known: false }, true, d)).toEqual({ level: 5, due: '2026-12-31', known: true });
expect(review({ level: 5, due: d, known: true }, true, d)).toEqual({ level: 5, due: '2026-12-31', known: true });
expect(review({ level: 5, due: d, known: true }, false, d)).toEqual({ level: 1, due: '2026-12-02', known: false });
expect(isDue({ level: 2, due: '2026-12-01', known: false }, '2027-02-01')).toBe(true);   // longue absence
expect(isDue({ level: 2, due: '2026-12-05', known: false }, '2026-12-01')).toBe(false);  // date reculée
```

- [ ] **Step 2 :** `npm test` : échec. **Step 3 :** écrire `srs.ts`. **Step 4 :** `npm test` passe.
- [ ] **Step 5 :** Commit « Révision automatique à cinq niveaux ».

---

### Task 5: Progression enregistrée

**Files:**
- Create: `src/core/progress.ts`, `src/platform/storage.ts`, `tests/core/progress.test.ts`

**Interfaces:**
- Consumes: `ItemState` (tâche 4), `Day`.
- Produces :

```ts
export interface Settings { textSize: 'normal' | 'grand' | 'tres-grand'; slowVoice: boolean; speakCards: boolean }
export interface Progress {
  version: 1;
  items: Record<string, ItemState>;   // clé = identifiant d'élément ; présent = « appris »
  lessonsDone: string[];              // identifiants de leçon, sans doublon
  daysVisited: Day[];                 // sans doublon
  lastDailyDone: Day | null;
  settings: Settings;
}
export function emptyProgress(): Progress;   // réglages : 'grand', slowVoice false, speakCards true
export function repair(raw: unknown): Progress;
export interface KeyValueStore { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void> }
export function loadProgress(store: KeyValueStore): Promise<Progress>;   // clé 'progress-v1'
export function saveProgress(store: KeyValueStore, p: Progress): Promise<void>;
export function learnedCount(p: Progress): number;   // nombre de clés de items
export function daysCount(p: Progress): number;
```

- `src/platform/storage.ts` exporte `createStore(): KeyValueStore`, bâti sur `@capacitor/preferences` (qui utilise le
  stockage du navigateur hors téléphone).

- [ ] **Step 1 : Tests qui échouent** (avec un faux magasin en mémoire) :
  - aller-retour : `saveProgress` puis `loadProgress` rend un objet égal ;
  - magasin vide : `loadProgress` rend `emptyProgress()` ;
  - texte illisible (`'{pas du json'`) : rend `emptyProgress()`, sans exception ;
  - `repair` garde ce qui est valide et répare le reste : un élément au `level: 9` ou sans `due` est retiré, les
    autres restent ; `settings` absent ou avec une valeur inconnue reprend les réglages par défaut ; `lessonsDone`
    avec doublons est dédoublonné ; `repair(null)`, `repair(42)`, `repair([])` rendent `emptyProgress()` ;
  - un `get` qui rejette : `loadProgress` rend `emptyProgress()` ; un `set` qui rejette : `saveProgress` se résout.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test` passe.
- [ ] **Step 5 :** Commit « Progression enregistrée sur le téléphone ».

---

### Task 6: Composer une séance et reporter ses résultats

**Files:**
- Create: `src/core/choices.ts`, `src/core/session.ts`, `src/core/apply.ts`, et leurs tests dans `tests/core/`

**Interfaces:**
- Consumes: tâches 3, 4, 5.
- Produces :

```ts
export type Rng = () => number;   // comme Math.random ; les tests passent un générateur à graine fixe
export function pickChoices(item: Item, field: 'fr' | 'en', rng: Rng): string[];
// 3 textes distincts, mélangés, dont item[field]. Mauvaises réponses prises dans la même leçon, puis le même thème.

export type CardType = 'discover' | 'recognize' | 'listen' | 'translate' | 'order' | 'speak';
export interface Card { type: CardType; item: Item; choices: string[] }   // choices vide hors choix multiples
export type SessionKind = 'daily' | 'lesson' | 'review';
export interface SessionPlan { kind: SessionKind; scored: boolean; lessonId: string | null; cards: Card[] }

export const MAX_REVIEW = 8, MAX_NEW = 4, PLANNED_CARDS = 16, MAX_SPEAK = 2;
export function currentLesson(p: Progress): Lesson | null;   // première leçon absente de lessonsDone ; null si tout fini
export function dueItems(p: Progress, today: Day): Item[];   // échéance la plus ancienne d'abord, puis ordre du programme
export function planDaily(p: Progress, today: Day, rng: Rng): SessionPlan;
export function planLesson(p: Progress, lessonId: string, rng: Rng): SessionPlan;

export interface CardResult { itemId: string; type: CardType; correct: boolean }   // premier essai seulement
export function applySession(base: Progress, plan: SessionPlan, results: CardResult[], today: Day, finished: boolean): Progress;
```

Règles de `planDaily` (`kind: 'daily'`, `scored: true`) :
1. Révisions : les `MAX_REVIEW` premiers de `dueItems`. Une carte chacune, selon le niveau : niveaux 1 et 2
   `recognize`, niveau 3 `listen`, niveaux 4 et 5 `translate` ; une phrase de niveau 3 ou plus reçoit `order`.
2. Nouveautés : les éléments de `currentLesson` absents de `p.items`, dans l'ordre, au nombre de
   `min(MAX_NEW, floor((PLANNED_CARDS - révisions) / 2))`.
3. Ordre des cartes : toutes les révisions ; puis pour les nouveautés, tous les `discover`, puis tous les
   `recognize` ; puis, tant que le total reste sous `PLANNED_CARDS`, un `listen` par nouveauté ; puis, si
   `p.settings.speakCards`, un `speak` pour chacune des `MAX_SPEAK` premières nouveautés.
4. Programme fini et rien à échéance : `kind: 'review'`, `scored: false`, les 8 éléments dont l'échéance (`due`) est
   la plus proche, une carte chacun selon la règle 1.

Règles de `planLesson` (`kind: 'lesson'`) : tous les éléments de la leçon, sans limite : tous les `discover`, tous
les `recognize`, tous les `listen` (ou `order` pour les phrases), puis au plus `MAX_SPEAK` `speak` si activé.
`scored` vaut `false` si la leçon est déjà dans `lessonsDone` (la refaire ne change aucun niveau). Lève une erreur si
la leçon n'est ni faite ni la leçon en cours (pas de saut).

Règles de `applySession` : fonction pure, toujours calculée depuis `base` (la progression au début de la séance), donc
l'appeler plusieurs fois avec une liste de résultats qui s'allonge ne compte rien deux fois.
- Un élément absent de `base.items` et qui a au moins un résultat `discover` reçoit `firstSeen(today)`.
- Si `plan.scored` : un élément déjà présent, avec au moins un résultat noté, reçoit `review(état, tousCorrects, today)`.
  Les résultats `speak` et `discover` ne comptent jamais dans la note.
- Si `plan.scored` est faux : aucun élément déjà présent n'est modifié.
- Une leçon dont tous les éléments sont dans `items` est ajoutée à `lessonsDone`.
- `today` est ajouté à `daysVisited` dès qu'il y a au moins un résultat.
- `lastDailyDone = today` seulement si `finished` et `kind === 'daily'`.

- [ ] **Step 1 : Tests qui échouent**, au minimum :
  - `pickChoices` : 3 textes distincts dont le bon ; même résultat à graine égale ; jamais un texte égal au bon parmi
    les mauvais ;
  - progression vide : `planDaily` donne 4 `discover`, 4 `recognize`, 4 `listen`, 2 `speak`, sur les 4 premiers
    éléments de `t1-l1` ; avec `speakCards: false`, aucun `speak` ;
  - 12 éléments à échéance : 8 révisions, les plus anciennes d'abord, et 4 nouveautés à 2 cartes chacune (16 cartes
    hors `speak`) ;
  - 60 jours d'absence avec 40 éléments à échéance : toujours 8 révisions ; date reculée : aucune révision, pas
    d'erreur ;
  - leçon en cours à moitié vue : les nouveautés reprennent au premier élément non vu ;
  - programme fini, rien à échéance : `kind: 'review'`, `scored: false`, 8 cartes ;
  - `planLesson('t1-l1')` sur progression vide : tous les éléments, `scored: true` ; sur une leçon faite :
    `scored: false` ; `planLesson('t1-l3')` sur progression vide : erreur ;
  - `applySession` : nouveauté vue reçoit niveau 1 ; révision réussie monte ; une seule erreur sur un élément le
    ramène au niveau 1 ; un `speak` raté ne change rien ; `scored: false` ne modifie aucun élément présent ;
    `applySession(base, plan, r.slice(0, 5), …)` puis `applySession(base, plan, r, …)` donne le même résultat que le
    second appel seul ; `learnedCount` et `daysCount` ne diminuent jamais entre `base` et le résultat ;
    `lastDailyDone` inchangé si `finished` est faux.
- [ ] **Step 2 :** échec. **Step 3 :** écrire les trois fichiers. **Step 4 :** `npm test` passe.
- [ ] **Step 5 :** Commit « Composition d'une séance et report des résultats ».

---

### Task 7: Déroulé d'une séance et comparaison de la voix

**Files:**
- Create: `src/core/runner.ts`, `src/core/speech.ts`, et leurs tests

**Interfaces:**
- Consumes: `SessionPlan`, `Card`, `CardResult` (tâche 6).
- Produces :

```ts
export const HARD_CAP = 20;   // cartes montrées au plus dans une séance du jour
export interface RunnerState {
  plan: SessionPlan; queue: Card[]; index: number; shown: number;
  results: CardResult[]; answered: boolean; done: boolean;
}
export function startRunner(plan: SessionPlan): RunnerState;
export function currentCard(s: RunnerState): Card | null;
export function answer(s: RunnerState, correct: boolean): RunnerState;   // note la carte courante
export function next(s: RunnerState): RunnerState;                       // passe à la suivante, ou done
export function dropSpeak(s: RunnerState): RunnerState;                  // retire les cartes speak restantes
export function ratio(s: RunnerState): number;                           // 0 à 1, pour la barre

export function normalize(text: string): string;
export function matchesSpoken(expected: string, heard: string[]): boolean;
```

Règles du déroulé :
- `answer` n'a d'effet qu'une fois par carte (`answered`) : un second appui est ignoré.
- Une carte ratée de type `recognize`, `listen`, `translate` ou `order` est remise une seule fois en fin de file. Le
  résultat enregistré reste celui du premier essai. Jamais de remise pour `discover` ni `speak`.
- Pour `kind: 'daily'` ou `'review'` : aucune remise au-delà de `HARD_CAP` cartes montrées. Pas de plafond en `'lesson'`.
- `dropSpeak` sur la carte `speak` courante passe aussi à la suivante.

Règles de comparaison : `normalize` met en minuscules, remplace toutes les formes d'apostrophe par `'`, retire la
ponctuation, réduit les espaces. `matchesSpoken` est vrai si une des propositions, normalisée, est égale à l'attendu,
le contient, ou partage au moins 80 % de ses mots quand l'attendu a 3 mots ou plus. Les chiffres comptent comme leur
mot de zéro à douze (`2` vaut `two`).

- [ ] **Step 1 : Tests qui échouent** : parcours complet sans erreur (`done`, `ratio` 1) ; carte ratée remise une
  fois, pas deux ; double `answer` ignoré ; plafond de 20 respecté en séance du jour avec 16 cartes toutes ratées ;
  `dropSpeak` ; `matchesSpoken('Thank you!', ['thank you'])`, `("I don't know", ['i don’t know'])`,
  `('Two coffees, please', ['2 coffees please'])` vrais ; `('Good morning', ['good evening'])` et
  `('Hello', [])` faux.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test` passe.
- [ ] **Step 5 :** Commit « Déroulé d'une séance et comparaison de la voix ».

---

### Task 8: Habillage, textes, accueil et réglages

**Files:**
- Create: `src/ui/texts.ts`, `src/ui/styles.css`, `src/ui/app.ts`, `src/ui/screens/home.ts`,
  `src/ui/screens/settings.ts`, `tests/ui/texts.test.ts`, `tests/ui/home.test.ts`
- Modify: `src/main.ts` (retire l'écran d'essai, démarre l'appli), `index.html`

**Interfaces:**
- Consumes: tâches 2, 5, 6.
- Produces :

```ts
export interface App {
  progress: Progress; voice: Voice; store: KeyValueStore; rng: Rng; today(): Day;
  go(screen: Screen): void;
  save(p: Progress): Promise<void>;   // remplace app.progress, applique la taille du texte, enregistre
}
export type Screen =
  | { name: 'home' } | { name: 'session'; plan: SessionPlan } | { name: 'done'; plan: SessionPlan; newItems: Item[] }
  | { name: 'more' } | { name: 'words' } | { name: 'settings' };
export function startApp(root: HTMLElement, deps: { voice: Voice; store: KeyValueStore; rng: Rng; now: () => Date }): Promise<App>;
```

- Chaque écran est un module qui exporte `render(app: App, root: HTMLElement, screen): void`.
- `texts.ts` exporte un objet `T` qui contient **tous** les textes visibles ; aucun texte en dur dans les écrans.
  Les messages d'encouragement sont des tableaux, tirés au hasard avec `app.rng`.
- Taille du texte : classe sur `<html>` (`taille-normal`, `taille-grand`, `taille-tres-grand`) qui règle la taille
  de base à 20, 23 et 27 px ; toutes les autres tailles en `rem`.
- Le bouton retour du téléphone : sur un écran autre que l'accueil, revient à l'accueil (en séance, comme la croix) ;
  sur l'accueil, quitte l'appli.

Accueil, selon l'état :
- compteurs « Tu as appris N mots » et « Tu es venue N jours » (masqués tant que N vaut 0 ; au singulier pour 1) ;
- gros bouton : « Commencer » (séance du jour pas faite), sinon « Continuer » sous le message « Bravo, c'est fait
  pour aujourd'hui ! ». Les deux lancent `planDaily` ;
- bouton secondaire « Aller plus loin », liens « Mes mots » et « Réglages ».

Réglages : taille du texte (3 choix), « Voix lente » (oui, non), « Répéter au micro » (oui, non), bouton « Tester le
son » (dit « Hello! » ; si `hasEnglishVoice()` est faux, affiche une phrase simple et un bouton « Installer la voix
anglaise » qui appelle `openVoiceSetup`). Chaque changement est enregistré tout de suite.

- [ ] **Step 1 : Tests qui échouent** :
  - `texts.test.ts` : aucun texte de `T` (parcours récursif) ne contient U+2013 ni U+2014 ;
  - `home.test.ts` (happy-dom, fausse voix, faux magasin) : progression vide, le gros bouton dit « Commencer » et les
    compteurs sont absents ; avec `lastDailyDone` égal à aujourd'hui, il dit « Continuer » et le message de bravo est
    là ; un appui appelle `go` avec `name: 'session'` et un plan `daily` ; changer la taille du texte dans les
    réglages change la classe de `<html>` et enregistre.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test` et `npm run build` passent.
- [ ] **Step 5 :** Vérifier accueil et réglages dans le navigateur intégré en taille téléphone, aux trois tailles de
  texte : rien ne déborde, boutons d'au moins 56 px. Garder une capture de chaque.
- [ ] **Step 6 :** Commit « Accueil, réglages et habillage ».

---

### Task 9: Les cartes et l'écran de séance

**Files:**
- Create: `src/ui/screens/session.ts`, `src/ui/screens/done.ts`, `src/ui/cards/discover.ts`,
  `src/ui/cards/choice.ts`, `src/ui/cards/order.ts`, `src/ui/cards/speak.ts`, `tests/ui/session.test.ts`

**Interfaces:**
- Consumes: `App`, `Screen` (tâche 8), le déroulé (tâche 7), `applySession` (tâche 6).
- Produces : chaque carte exporte
  `render(app: App, root: HTMLElement, card: Card, onAnswer: (correct: boolean) => void, onNext: () => void): void`.
  `choice.ts` sert les trois types `recognize`, `listen`, `translate`.

Comportement de l'écran de séance :
- En haut : barre de progression (`ratio`) et une croix. La croix, le bouton retour et la mise en arrière-plan
  (`visibilitychange` vers `hidden`) enregistrent `applySession(base, plan, résultats, today, false)`, où `base` est
  la progression lue au début de la séance. La croix et le retour ramènent ensuite à l'accueil ; la mise en
  arrière-plan laisse la séance ouverte, pour la reprendre au retour.
- Fin de séance : `applySession(…, true)`, enregistrement, puis écran `done`.
- `discover` : anglais en gros, français, aide à la prononciation, boutons « Écouter » et tortue ; le son part tout
  seul à l'arrivée ; bouton « Suivant ». Compte comme réussie.
- `recognize` : anglais affiché et lu, 3 traductions françaises. `listen` : anglais lu mais caché, bouton
  « Réécouter », 3 traductions françaises. `translate` : français affiché, 3 réponses anglaises, chacune lue quand on
  la touche une première fois puis validée par un bouton « Valider ».
- `order` : les mots de `tokens(item)` mélangés en bas ; un appui les monte dans la phrase, un appui sur un mot monté
  le redescend ; « Valider » actif quand tous sont montés.
- Après une réponse : bonne, un message court tiré de `T` ; fausse, la bonne réponse est montrée et lue, ton neutre,
  couleur douce. Bouton « Suivant » dans les deux cas. Les boutons de réponse sont inactifs après le premier appui.
- `speak` : au premier `speak` de la séance, si `canListen()` est faux, `dropSpeak` sans aucun message. Sinon :
  bouton micro, `listen()`, puis `matchesSpoken`. Réussi : « Bien dit ! ». Raté : « Presque, écoute encore », le
  modèle est relu, un second essai, puis « Suivant » quoi qu'il arrive. Bouton « Je ne peux pas parler maintenant »
  qui appelle `dropSpeak`.
- La vitesse de la voix suit `settings.slowVoice` ; la tortue force toujours la vitesse lente.
- Si `speak` ne produit aucun son (voix absente), rien ne bloque : texte et boutons restent utilisables.

Écran `done` : félicitations, la liste des nouveautés du jour (anglais, français, bouton écouter), puis deux boutons
« Continuer » (lance `planDaily`, ou la leçon suivante si la séance était une leçon) et « C'est bon pour
aujourd'hui » (accueil). Si tout le programme vient d'être fini : un message de félicitations particulier.

- [ ] **Step 1 : Tests qui échouent** (happy-dom, fausse voix qui enregistre ses appels) :
  - une séance de 3 cartes menée au bout enregistre la progression et arrive sur `done` ;
  - une mauvaise réponse montre la bonne et la carte revient plus tard ;
  - deux appuis rapides sur deux réponses différentes : seul le premier compte ;
  - `canListen()` faux : aucune carte `speak` n'est affichée, la séance se termine normalement ;
  - `listen()` qui rend `[]` deux fois : « Suivant » est proposé, aucun niveau ne change ;
  - une voix dont `speak` ne fait rien et `hasEnglishVoice()` est faux : la séance se termine normalement ;
  - croix à mi-séance : les nouveautés déjà découvertes sont dans `items`, `lastDailyDone` inchangé ;
  - `visibilitychange` vers `hidden` deux fois de suite puis fin de séance : même progression finale que sans mise
    en arrière-plan.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test` et `npm run build` passent.
- [ ] **Step 5 :** Dans le navigateur intégré en taille téléphone, faire une séance entière et capturer chaque type
  de carte, à la taille « très grand » : rien ne déborde, y compris pour la phrase la plus longue du thème 1.
- [ ] **Step 6 :** Commit « Cartes et écran de séance ».

---

### Task 10: Aller plus loin

**Files:**
- Create: `src/ui/screens/more.ts`, `tests/ui/more.test.ts`

**Interfaces:**
- Consumes: `THEMES`, `currentLesson`, `planLesson`, `App`.

Comportement : la liste des 6 thèmes et de leurs leçons, chacune avec son état : faite (coche, bouton « Refaire »),
en cours (mise en avant, bouton « Faire cette leçon »), à venir (grisée, sans bouton, mention « Bientôt »). L'écran
s'ouvre défilé sur la leçon en cours. Programme fini : message de félicitations en tête, toutes les leçons en
« Refaire ». Aucune limite par jour, aucun message qui freine.

- [ ] **Step 1 : Tests qui échouent** : progression vide, seule `t1-l1` a un bouton « Faire cette leçon » ; après
  `t1-l1`, elle a « Refaire » et `t1-l2` est en cours ; « Faire cette leçon » ouvre une séance `lesson` notée,
  « Refaire » une séance non notée ; enchaîner trois leçons le même jour par « Continuer » depuis `done` fonctionne
  et `lessonsDone` en contient trois.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test` passe.
- [ ] **Step 5 :** Vérifier dans le navigateur intégré, capture.
- [ ] **Step 6 :** Commit « Aller plus loin ».

---

### Task 11: Mes mots

**Files:**
- Create: `src/ui/screens/words.ts`, `tests/ui/words.test.ts`

Comportement : les éléments présents dans `progress.items`, rangés par thème puis par leçon dans l'ordre du programme,
chaque ligne avec l'anglais, le français et un bouton pour écouter. Aucun niveau, aucune note affichée. Liste vide :
une phrase d'accueil qui renvoie vers « Commencer ».

- [ ] **Step 1 : Tests qui échouent** : liste vide ; 5 éléments appris de deux leçons, affichés dans l'ordre du
  programme sous leur thème ; un appui sur écouter appelle `voice.speak` avec l'anglais.
- [ ] **Step 2 à 4 :** échec, écriture, `npm test` passe. **Step 5 :** capture. **Step 6 :** Commit « Mes mots ».

---

### Task 12: Les cinq autres thèmes

**Files:**
- Create: `src/content/themes/t2.ts` à `t6.ts`
- Modify: `src/content/index.ts`

Leçons, dans l'ordre :
- **t2 Se présenter** : « Je m'appelle », « D'où je viens », « Comment ça va ? », « Mon âge, mon métier »,
  « Parlez lentement, s'il vous plaît ».
- **t3 Chiffres, jours et heure** : « De un à cinq », « De six à dix », « Les jours de la semaine », « Quelle heure
  est-il ? », « Aujourd'hui, demain, hier ».
- **t4 Au café et au restaurant** : « Commander une boisson », « Commander à manger », « Une table pour deux »,
  « Les aliments courants », « L'addition, s'il vous plaît ».
- **t5 En voyage** : « À l'aéroport », « À l'hôtel », « Demander son chemin », « Les transports », « En cas de souci ».
- **t6 Discuter** : « La famille », « La météo », « Ce que j'aime », « Les loisirs », « Rester en contact ».

- [ ] **Step 1 :** Écrire les cinq fichiers (un rédacteur par fichier possible, en parallèle), mêmes règles qu'en
  tâche 3. « Les jours de la semaine » a 7 éléments.
- [ ] **Step 2 :** `npm test` : le test de contenu de la tâche 3 passe sur les 30 leçons.
- [ ] **Step 3 : Relecture par un relecteur neuf**, qui n'a pas écrit le contenu, sur les 6 thèmes : anglais juste et
  naturel, traduction française exacte et simple, aide à la prononciation lisible par une personne francophone sans
  aucune notion d'anglais, aucune phrase qui emploie un mot pas encore vu, aucune leçon où deux éléments se
  ressemblent au point de rendre un choix multiple injuste. Corriger sans changer les identifiants du thème 1.
- [ ] **Step 4 :** `npm test` passe. Commit « Thèmes deux à six ».

---

### Task 13: Finitions et première version

**Files:**
- Create: `README.md`, icône et écran de démarrage dans `android/app/src/main/res/`
- Modify: `.github/workflows/release.yml` si l'essai de la tâche 2 a montré un défaut

- [ ] **Step 1 :** Icône simple et lisible (pas de drapeau, pas de visage), nom affiché « English ».
- [ ] **Step 2 :** `README.md` en français : ce que fait l'appli, comment l'installer sur un téléphone Android pas à
  pas en mots simples, comment construire, licence MIT, mention des skills Superpowers (MIT) présents dans
  `.claude/skills`.
- [ ] **Step 3 : Passe complète dans le navigateur intégré**, taille téléphone, progression vide puis progression
  avancée : première séance, séance avec révisions, « Aller plus loin » sur deux leçons de suite, « Mes mots », les
  trois tailles de texte, programme fini. Captures à l'appui. Relire chaque écran contre la liste « Ce qui serait un
  échec » de la spec.
- [ ] **Step 4 :** `npm test`, `npm run build`, envoi ; vérifier `gh run list` au vert.
- [ ] **Step 5 : ACCORD DU DEMANDEUR REQUIS** pour publier `v1.0.0`. Après accord : étiquette, vérifier que l'APK est
  joint et que le workflow est vert.
- [ ] **Step 6 :** Le demandeur installe la version par-dessus l'essai et fait une séance complète sur le vrai
  téléphone, son et micro compris, avant de le remettre à l'utilisatrice.

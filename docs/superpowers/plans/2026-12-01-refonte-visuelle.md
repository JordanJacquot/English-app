# Refonte visuelle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner à English-app un style moderne (direction « Violet vif ») avec un mode nuit (couleurs « Nuit »), un
bouton jour / nuit, une barre d'onglets et un accueil qui annonce la séance du jour.

**Architecture:** Les couleurs deviennent des variables CSS définies par thème, le thème est une classe sur `<html>`
et un réglage enregistré. Les composants partagés (boutons, cartes, choix, bandeau de retour, barre d'onglets, icônes)
sont redessinés une fois dans `src/ui`, puis chaque écran les reprend. Aucune règle d'apprentissage ne change.

**Tech Stack:** TypeScript, Vite, Vitest + happy-dom, Capacitor 9, police `@fontsource-variable/plus-jakarta-sans`
(OFL, embarquée par Vite).

**Spec:** `docs/superpowers/specs/2026-12-01-refonte-visuelle-design.md` (et, pour les règles générales,
`docs/superpowers/specs/2026-12-01-english-app-design.md`).

## Global Constraints

- Interface en français, mots simples, aucun mot technique, aucun tiret long (U+2013, U+2014) ; espace insécable
  avant `? ! :` ; tous les textes visibles dans `src/ui/texts.ts`.
- Texte courant d'au moins `1rem` (base 20, 23, 27 px selon le réglage), boutons d'au moins 56 px de haut.
- Contraste : 4,5:1 pour le texte, 3:1 pour les grands titres (24 px et plus) et les contours utiles, dans les DEUX
  thèmes. Juste en vert, « pas tout à fait » en ambre doux, jamais de rouge.
- Jamais de reproche ; aucune étape bloquante ; les compteurs ne baissent jamais.
- Aucune ressource chargée depuis internet (police embarquée, icônes en SVG dans le code, pas d'émoji).
- `src/core` sans DOM ni Capacitor ; `src/ui` sans import Capacitor direct ; `src/content` inchangé.
- Rien de personnel dans le dépôt. Commits en français, terminés par
  `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Sur le PC : aucune fenêtre (pas d'émulateur, pas de navigateur, pas de `npm run dev` par un agent), pas de tests
  ni de construction pendant une partie de jeu, jamais Gradle.

Couleurs de référence, à reprendre telles quelles sauf contraste insuffisant :

| Variable | Jour | Nuit |
|---|---|---|
| `--fond` | #FFFFFF | #0E1320 |
| `--carte` | #F3F0FF | #182033 |
| `--bordure` | #ECE9F8 | #263149 |
| `--texte` | #17132B | #F2F5FA |
| `--texte-doux` | #6B6785 | #A9B4C7 |
| `--accent` | #5B3DF5 | #5EEAD4 |
| `--sur-accent` | #FFFFFF | #06221D |
| `--accent-fonce` | #3A22C9 | #5EEAD4 |
| `--touche` / `--touche-fond` / `--touche-texte` | #FFC83D / #FFF6DD / #8A5A00 | #FFC83D / #2A2613 / #FFD875 |
| `--juste-fond` / `--juste-trait` / `--juste-texte` | #E6F7EE / #1E9E5A / #0F5C33 | #11302E / #5EEAD4 / #D8FFF8 |
| `--faux-fond` / `--faux-trait` / `--faux-texte` | #FFF4DC / #C98A00 / #6B4700 | #2E2710 / #E0B040 / #FFE7A8 |

## Review Focus

1. **Ancienne sauvegarde sans le champ `theme`** : l'appli s'ouvre en mode jour, rien n'est perdu. Test en tâche 1.
2. **Annonce de l'accueil différente de la séance réelle** (programme fini, rien à revoir, voix absente, leçon presque
   finie) : les nombres annoncés sont ceux de la séance lancée. Test en tâches 1 et 2.
3. **Mode nuit : un état qui ne se voit plus** (choix sélectionné, juste, pas tout à fait, bouton désactivé, focus,
   leçon « Bientôt ») : chaque état a ses couleurs dans les deux thèmes. Test de présence des variables en tâche 2,
   vérification à l'écran par le contrôleur après chaque tâche.
4. **Barre d'onglets pendant une séance** : absente en séance et sur l'écran de fin. Test en tâche 3.
5. **Texte très grand sur petit écran (320 px)** : rien ne déborde, la barre d'onglets reste sur une ligne et
   lisible. Vérification à l'écran par le contrôleur.

---

### Task 1: Réglage du thème et annonce de la séance

**Files:**
- Modify: `src/core/progress.ts`, `src/core/session.ts`, `tests/core/progress.test.ts`, `tests/core/session.test.ts`

**Interfaces:**
- Produces : `Settings` gagne `theme: 'jour' | 'nuit'` (défaut `'jour'` dans `emptyProgress`, repris par `repair`
  quand le champ manque ou vaut autre chose).
- Produces, dans `src/core/session.ts` :

```ts
export interface DailyPreview { kind: 'daily' | 'review'; fresh: number; review: number; lesson: Lesson | null;
  lessonIndex: number; lessonCount: number; lessonSeen: number; lessonSize: number }
export function previewDaily(p: Progress, today: Day): DailyPreview;
```

`fresh` et `review` sont le nombre d'éléments nouveaux et d'éléments à revoir de la séance que `planDaily` composerait
(pas le nombre de cartes). `lesson` est `currentLesson(p)`, `lessonIndex` son rang à partir de 1 dans `allLessons()`
(0 si programme fini), `lessonCount` le nombre total de leçons, `lessonSeen` et `lessonSize` le nombre d'éléments de
cette leçon déjà vus et son total. `planDaily` et `previewDaily` partagent le même calcul des éléments (une fonction
interne commune), sans dupliquer la logique.

- [ ] **Step 1 : Tests qui échouent** : `repair` d'une sauvegarde sans `theme` ou avec `theme: 'x'` donne `'jour'`, et
  garde `'nuit'` ; pour au moins cinq états (vide, 12 éléments dus, leçon à moitié vue, programme fini sans rien de
  dû, sauvegarde réparée où tout est marqué fait) : `previewDaily(p, d).fresh` et `.review` égalent le nombre
  d'éléments distincts nouveaux et à revoir dans `planDaily(p, d, rng).cards`, et `kind` égale celui du plan ;
  `lessonIndex`, `lessonSeen`, `lessonSize` corrects sur la leçon à moitié vue.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts.
- [ ] **Step 5 :** Commit « Thème dans les réglages et annonce de la séance du jour ».

---

### Task 2: Nouveau style, deux thèmes, barre d'onglets, accueil

**Files:**
- Create: `src/ui/icons.ts`, `src/ui/tabs.ts`, `src/ui/theme.ts`, `tests/ui/theme.test.ts`, `tests/ui/tabs.test.ts`
- Modify: `src/ui/styles.css` (réécrit), `src/ui/texts.ts`, `src/ui/app.ts`, `src/ui/dom.ts`,
  `src/ui/screens/home.ts`, `index.html`, `package.json`, `tests/ui/home.test.ts`, `tests/ui/texts.test.ts`

**Interfaces:**
- Consumes : `Settings.theme`, `previewDaily` (tâche 1).
- Produces :
  - `src/ui/theme.ts` : `applyTheme(theme: 'jour' | 'nuit'): void` (classe `theme-jour` ou `theme-nuit` sur `<html>`,
    et `meta[name=theme-color]` mis à la couleur de fond du thème) ; appelé par `app.save` et au démarrage, à côté de
    la taille du texte.
  - `src/ui/icons.ts` : `icon(name: IconName): SVGElement` avec au moins `home`, `path`, `book`, `sliders`, `sun`,
    `moon`, `close`, `sound`, `turtle`, `mic`, `check`, `arrow`, `play`, `again` ; traits de 2 à 2,6, `currentColor`,
    `aria-hidden="true"`. Les émoji de `T.cards.icons` disparaissent ; les écrans existants passent par `icon()`.
  - `src/ui/tabs.ts` : `tabBar(app: App, current: 'home' | 'more' | 'words' | 'settings'): HTMLElement`, une `<nav>`
    de 4 vrais boutons (icône au-dessus du libellé, onglet courant marqué par `aria-current="page"` et la couleur
    d'accent), fixée en bas, qui respecte la zone sûre ; les écrans qui l'affichent réservent sa hauteur.
  - `styles.css` : toutes les couleurs par les variables du tableau des contraintes, définies sous `.theme-jour` et
    `.theme-nuit` ; les classes existantes gardent leurs noms (`.bouton`, `.bouton-principal`, `.bouton-secondaire`,
    `.lien`, `.carte`, `.titre`, `.choix`, `.etat-juste`, `.etat-faux`, `.barre`, et celles ajoutées depuis) et
    reçoivent le nouveau dessin ; nouvelles classes documentées en tête de fichier (`.tuile`, `.carte-accent`,
    `.onglets`, `.bandeau`, `.bouton-rond`, `.surtitre`). Police : `@fontsource-variable/plus-jakarta-sans` importée
    dans le point d'entrée, `font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif`.
- Accueil : salutation et, en haut à droite, le bouton jour / nuit (icône lune en mode jour, soleil en mode nuit,
  `aria-label` de `T`, il enregistre le réglage) ; carte d'accent « Séance du jour » avec « N nouveaux mots » et
  « M mots à revoir » tirés de `previewDaily` (lignes omises quand le nombre vaut 0 ; séance de révision libre :
  « Révision de tes mots ») et le bouton « Commencer » ou « Continuer » (mêmes règles qu'aujourd'hui, bravo compris) ;
  deux tuiles « mots appris » et « jours de présence » (absentes à 0, comme aujourd'hui) ; carte « Leçon en cours »
  (titre, « Leçon X sur N », barre `lessonSeen / lessonSize`), absente quand le programme est fini ; l'avis de voix
  manquante garde son comportement ; barre d'onglets en bas. Les liens « Aller plus loin », « Mes mots »,
  « Réglages » de l'accueil sont remplacés par la barre d'onglets.

- [ ] **Step 1 : Tests qui échouent** : `applyTheme` pose la bonne classe et retire l'autre ; le thème enregistré est
  appliqué au démarrage ; le bouton jour / nuit bascule, enregistre, et change d'icône et d'étiquette ; `tabBar`
  rend 4 boutons, marque le courant, et chaque bouton navigue vers son écran ; l'accueil affiche les nombres de
  `previewDaily` et lance une séance dont le plan contient exactement ces nombres d'éléments ; `styles.css` (lu comme
  texte dans le test) définit chaque variable du tableau sous `.theme-jour` ET sous `.theme-nuit`, et ne contient
  aucune couleur en dur hors de ces deux blocs (hors `transparent`, `currentColor` et ombres en `rgba`) ; aucun
  caractère émoji dans `T` (test générique sur les plages Unicode des pictogrammes).
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts, sortie propre ; le
  dossier `dist` contient le fichier de police.
- [ ] **Step 5 :** Commit « Nouveau style, mode jour et mode nuit, barre d'onglets, accueil ».

---

### Task 3: Séance, cartes et écran de fin dans le nouveau style

**Files:**
- Modify: `src/ui/screens/session.ts`, `src/ui/screens/done.ts`, `src/ui/cards/*.ts`, `src/ui/styles.css`,
  `src/ui/texts.ts`, `tests/ui/session.test.ts`

Comportement inchangé (déroulé, enregistrements, voix, micro, tous les garde-fous existants). Dessin : en-tête avec
croix ronde et barre de progression ; le mot dans une carte teintée (`.carte`) avec un surtitre (« Que veut dire ce
mot ? », « Écoute et choisis », « Comment dit-on ? », « Remets dans l'ordre », « À toi de le dire »), l'anglais en
grand, l'aide à la prononciation en italique, un gros bouton rond pour écouter et le bouton tortue ; les choix en
grandes lignes arrondies à bordure, le choix juste avec une coche ; le retour dans un bandeau (`.bandeau`) juste ou
pas tout à fait, qui contient le message et le bouton « Suivant » ; carte Dire avec un grand bouton micro rond ;
mots à remettre dans l'ordre en pastilles. Écran de fin : grand titre, tuile du nombre de mots découverts, liste des
mots, deux boutons. Ni la séance ni l'écran de fin n'affichent la barre d'onglets.

- [ ] **Step 1 : Tests qui échouent** : aucun élément `.onglets` en séance ni sur l'écran de fin ; chaque type de
  carte affiche son surtitre tiré de `T` ; le choix juste porte une icône de coche après la réponse ; le bandeau de
  retour contient le message et « Suivant ». Tous les tests existants de la séance restent verts sans affaiblir
  leurs assertions.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build` verts.
- [ ] **Step 5 :** Commit « Séance, cartes et écran de fin dans le nouveau style ».

---

### Task 4: Parcours, Mes mots, Réglages, Android

**Files:**
- Modify: `src/ui/screens/more.ts`, `src/ui/screens/words.ts`, `src/ui/screens/settings.ts`, `src/ui/styles.css`,
  `src/ui/texts.ts`, leurs tests, `android/app/src/main/res/values/colors.xml`,
  `android/app/src/main/res/values/ic_launcher_background.xml`,
  `android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml`, `README.md`

- Les trois écrans affichent la barre d'onglets (onglet courant marqué) et perdent leur bouton « Retour » du haut ;
  le bouton retour du téléphone ramène toujours à l'accueil. Le titre de l'écran « Aller plus loin » devient
  « Parcours » (le libellé de l'onglet) ; ses états Faite, En cours, Bientôt gardent leur sens, dans le nouveau
  dessin (pastille numérotée par leçon, leçon en cours mise en avant en accent).
- Réglages : nouvelle ligne « Apparence » avec « Jour » et « Nuit », avant la taille du texte ; même effet que le
  bouton de l'accueil.
- Android (XML seulement, jamais Gradle) : fond de démarrage et fond de l'icône en blanc `#FFFFFF`, bulle de l'icône
  en violet `#5B3DF5`.
- README : une phrase sur les deux modes et la barre d'onglets, noms d'écrans mis à jour.

- [ ] **Step 1 : Tests qui échouent** : chaque écran contient la barre d'onglets avec le bon onglet courant et plus
  de bouton « Retour » ; « Apparence » bascule le thème, l'enregistre et marque le choix courant ; les tests
  existants adaptés sans perdre de vérification.
- [ ] **Step 2 :** échec. **Step 3 :** écrire. **Step 4 :** `npm test`, `npm run build`, `npx cap sync android`.
- [ ] **Step 5 :** Commit « Parcours, Mes mots et Réglages dans le nouveau style ».

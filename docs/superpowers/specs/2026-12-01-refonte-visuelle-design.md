# English-app : refonte visuelle, mode jour et mode nuit

Date : 2026-12-01

## Intention

La première version fonctionne, mais son apparence fait datée. On lui donne un visage moderne, qui ne fait pas bon
marché, sans rien changer à la façon d'apprendre. Le public reste le même : une personne débutante, peu à l'aise avec
un téléphone. La lisibilité et la simplicité passent toujours avant l'effet.

## Décisions du demandeur

- Le mode de base est la direction « Violet vif » des maquettes (direction A) : fond blanc, violet électrique,
  touche de jaune, formes rondes.
- Un mode nuit s'ajoute, avec les couleurs de la direction « Nuit » (direction B) : fond bleu nuit, accent vert
  menthe.
- On passe de l'un à l'autre à volonté par un bouton jour / nuit (soleil et lune).

## Buts

- Tous les écrans existants reprennent le nouveau style : accueil, séance et ses six cartes, fin de séance,
  « Aller plus loin », « Mes mots », réglages.
- Deux thèmes complets, jour et nuit, avec le même agencement : seules les couleurs changent.
- Une barre d'onglets en bas : Accueil, Parcours, Mes mots, Réglages. « Parcours » est le nouveau nom, dans la
  barre, de l'écran « Aller plus loin ».
- L'accueil montre, avant de commencer, ce que contient la séance du jour (nombre de nouveaux mots, nombre de mots à
  revoir) et la leçon en cours avec sa progression.
- Le choix jour / nuit est gardé d'une ouverture à l'autre.

## Hors périmètre

- Nouveaux types d'exercices : c'est le chantier suivant, à part.
- Nouveau contenu de leçons, changement des règles de révision ou de composition des séances.
- Mascotte, animations élaborées, sons d'interface.
- Refonte de l'icône de l'appli (elle reprend seulement le violet du nouveau thème).

## Ce qui serait un échec

- Un texte moins lisible qu'avant : contraste insuffisant, texte courant sous 20 px, boutons sous 56 px.
- Un mode nuit où une information ne se voit plus (état juste ou faux, bouton désactivé, anneau de focus).
- Une barre d'onglets qui s'affiche pendant une séance et permet d'en sortir par erreur.
- Tout ce que la première conception interdisait déjà : reproche, mot technique, étape bloquante, tiret long.

## Approches envisagées

1. **Deux jeux de couleurs sur le même agencement, par variables CSS. Retenue.** La feuille de style actuelle repose
   déjà sur des variables (couleurs, rayons, espacements) et des classes partagées. On redessine les composants une
   fois, et chaque thème n'est qu'une liste de valeurs. Un seul agencement à tester, deux thèmes garantis cohérents.
2. **Deux agencements distincts**, la direction B reprise telle quelle avec son anneau et ses propres polices.
   Écartée : tout serait à construire et à vérifier en double, et l'utilisatrice retrouverait une appli différente en
   changeant de mode.
3. **Suivre automatiquement le réglage clair / sombre du téléphone.** Écartée comme seul mécanisme : le demandeur
   veut un bouton pour choisir. Le réglage du téléphone ne sert pas, même au premier lancement, pour qu'elle ne
   tombe jamais par surprise sur une appli sombre.

## Le style

- Police unique pour les deux modes : Plus Jakarta Sans (graisses 500 à 800), **embarquée dans l'appli** (licence
  libre OFL), car l'appli doit marcher sans internet. La licence de la police est ajoutée au dépôt.
- Formes : cartes aux coins très arrondis (20 à 28 px), boutons pleins et hauts, grands chiffres pour les compteurs.
- Icônes dessinées en traits (SVG dans le code), plus d'émoji : leur rendu dépend du téléphone.

Couleurs de référence (le constructeur ajuste si un contraste ne passe pas) :

| Rôle | Jour | Nuit |
|---|---|---|
| Fond de page | #FFFFFF | #0E1320 |
| Fond de carte | #F3F0FF | #182033 |
| Bordure douce | #ECE9F8 | #263149 |
| Texte | #17132B | #F2F5FA |
| Texte secondaire | #6B6785 | #A9B4C7 |
| Accent (boutons, barre de progression) | #5B3DF5 | #5EEAD4 |
| Texte sur accent | #FFFFFF | #06221D |
| Accent foncé (liens, titres d'accent) | #3A22C9 | #5EEAD4 |
| Seconde touche (compteur de jours) | #FFC83D sur #FFF6DD, texte #8A5A00 | #FFC83D, texte #0E1320 |
| Juste | fond #E6F7EE, trait #1E9E5A, texte #0F5C33 | fond #11302E, trait #5EEAD4, texte #D8FFF8 |
| Pas tout à fait | ambre doux, jamais de rouge | ambre doux, jamais de rouge |

## Les écrans

- **Accueil** : salutation ; grande carte violette « Séance du jour » avec « N nouveaux mots », « M mots à revoir »,
  et le bouton « Commencer » (ou « Continuer » quand la séance du jour est faite, avec le bravo) ; deux tuiles
  « mots appris » et « jours de présence » ; carte « Leçon en cours » avec son titre, « leçon X sur 30 » et une barre
  de progression ; l'avis de voix anglaise manquante quand il s'applique. Le bouton jour / nuit est en haut à droite.
- **Séance et cartes** : même déroulé qu'aujourd'hui. En-tête avec la croix et la barre de progression ; le mot dans
  une carte teintée avec un gros bouton rond pour écouter ; choix en grandes lignes arrondies ; retour « juste » ou
  « pas tout à fait » dans un bandeau en bas avec le bouton « Suivant ». Pas de barre d'onglets pendant une séance ni
  sur l'écran de fin.
- **Parcours** (« Aller plus loin »), **Mes mots**, **Réglages** : même contenu, nouveau style, barre d'onglets en
  bas. Le bouton « Retour » en haut de ces écrans disparaît, la barre d'onglets le remplace ; le bouton retour du
  téléphone ramène toujours à l'accueil.
- **Réglages** : gagne une ligne « Apparence » avec deux choix, « Jour » et « Nuit », qui fait la même chose que le
  bouton de l'accueil.

## Technique (choix du concepteur)

- Le thème est une classe sur `<html>` (`theme-jour`, `theme-nuit`), comme la taille du texte aujourd'hui ; les
  couleurs sont des variables CSS définies par thème.
- `Settings` gagne `theme: 'jour' | 'nuit'`, valeur par défaut `'jour'` ; `repair` accepte les anciennes
  sauvegardes sans ce champ. `index.html` pose `theme-jour` avant le chargement pour éviter un éclair blanc ou noir,
  et la couleur de la barre du téléphone suit le thème.
- Les nombres affichés sur l'accueil (nouveaux mots, mots à revoir) viennent d'une fonction pure dans `src/core`
  qui lit le même calcul que `planDaily`, sans tirer de cartes au hasard, pour que l'annonce et la séance réelle
  concordent toujours.
- La barre d'onglets est un composant de `src/ui`, affiché par les écrans qui la veulent ; la navigation existante
  (`go`, registre d'écrans) ne change pas.
- Le fond de démarrage Android et l'icône reprennent les couleurs du thème jour.

## Vérification

- Tests : thème gardé et réappliqué au démarrage, ancienne sauvegarde sans thème, bouton jour / nuit, onglets,
  nombres de l'accueil égaux à ceux de la séance réellement lancée, absence de barre d'onglets en séance.
- Contrastes calculés pour chaque couple texte / fond des deux thèmes (4,5:1 pour le texte, 3:1 pour les grands
  titres et les contours utiles).
- Chaque écran capturé dans les deux thèmes, à 375 px et à 320 px avec le texte « très grand ».
- Essai sur un vrai téléphone par le demandeur avant de publier.

## Laissé au constructeur

- Le découpage des fichiers de style, le dessin exact des icônes, les petites transitions (courtes, désactivées si
  le téléphone demande moins d'animations).

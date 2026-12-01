# English

Une appli Android pour apprendre l'anglais tout doucement, quand on part de zéro.

Elle est pensée pour une personne francophone, débutante en anglais et pas très à l'aise avec un téléphone :
gros texte, gros boutons, tout est expliqué en français avec des mots simples, et rien ne met jamais en échec.

## Ce que fait l'appli

- Une séance par jour d'environ 5 minutes, lancée par un seul gros bouton.
- Chaque mot et chaque phrase s'écoutent, à vitesse normale ou lente.
- On répète à voix haute, et l'appli dit si elle a bien compris.
- Les mots déjà vus reviennent tout seuls au bon moment, sans rien régler.
- 30 leçons rangées en 6 thèmes :
  1. Premiers mots
  2. Se présenter
  3. Chiffres, jours et heure
  4. Au café et au restaurant
  5. En voyage
  6. Discuter
- Elle marche sans internet (sauf la reconnaissance de la voix, voir plus bas).
- Pas de publicité, pas de compte, pas d'argent, aucun message qui culpabilise.

## Les écrans

- **Accueil** : un gros bouton « Commencer » pour la séance du jour, et un bouton rond pour passer du mode jour au
  mode nuit. Les compteurs (mots appris, jours de présence) ne baissent jamais.
- **La barre d'onglets**, en bas : Accueil, Parcours, Mes mots et Réglages. L'appli existe en mode jour et en mode nuit,
  au choix, à l'accueil ou dans les Réglages.
- **La séance** : des cartes, une par écran, avec une barre de progression et une croix pour arrêter (ce qui est fait
  reste acquis). On découvre des mots, on choisit la bonne traduction, on remet une phrase dans l'ordre, on la dit.
  S'y ajoutent peu à peu : vrai ou faux, le mot manquant dans une phrase, épeler un mot avec des lettres, et un petit
  jeu en fin de séance (relier chaque mot à sa traduction, téléphone tenu en largeur, ou retrouver les paires
  cachées). Un court écran « Nouveau jeu » présente chaque exercice la première fois.
- **Les petites conversations** : douze scènes de la vie de tous les jours (au café, à l'hôtel, pour se présenter).
  L'autre personne parle, on choisit la bonne réponse parmi trois. Chacune s'ouvre après une leçon, et se retrouve
  ensuite dans le Parcours.
- **Parcours** : le chemin des leçons. Pour qui veut avancer plus vite, on peut enchaîner autant de leçons qu'on
  veut, ou refaire une leçon déjà faite.
- **Mes mots** : tout ce qu'on a déjà vu, rangé par thème, avec un bouton pour écouter.
- **Réglages** : l'apparence (jour ou nuit), la taille du texte, la vitesse de la voix, les cartes où l'on parle, et un
  bouton « Tester le son ».

## Installer l'appli sur un téléphone Android

Il faut un téléphone Android 9 ou plus récent. L'installation se fait en quelques minutes, par la personne qui aide.

1. Sur le téléphone, ouvrir la page de téléchargement du projet (sur la page du projet, la partie « Releases » ou
   « Versions »), puis choisir la version la plus récente, celle qui est tout en haut.
2. Toucher le fichier dont le nom se termine par `.apk` : il se télécharge.
3. Si le téléphone prévient que ce fichier peut être risqué, répondre qu'on veut le garder.
4. Ouvrir le fichier téléchargé. Le téléphone peut dire qu'il bloque les applis qui ne viennent pas du Play Store :
   toucher « Paramètres », activer l'interrupteur, puis revenir en arrière.
5. Toucher « Installer », puis « Ouvrir ».
6. La première fois qu'on touche le micro dans l'appli, le téléphone demande s'il peut l'utiliser : répondre oui.

**Pour mettre à jour** : on fait exactement pareil avec la nouvelle version, par-dessus l'ancienne. Rien à désinstaller,
et la progression est conservée.

## Vie privée

Tout reste sur le téléphone : la progression est enregistrée dans l'appli seulement. Il n'y a ni compte ni connexion.
La seule chose qui sort du téléphone, c'est la voix, envoyée au service de reconnaissance vocale du téléphone lui-même
quand on utilise le micro.

## Pour les développeurs

Le code est en TypeScript, construit avec Vite, sans gros cadre d'interface, et emballé en appli Android avec Capacitor.
Aucun outil Android n'est nécessaire sur son poste.

```
npm ci            installer les dépendances
npm test          lancer les tests
npm run build     vérifier les types et construire la partie web
```

Le fichier d'installation (APK) est fabriqué et signé par le workflow GitHub Actions de publication, quand on envoie une
étiquette de version qui commence par `v` (par exemple `v1.0.0`). Il est alors joint à la version publiée. La clé de
signature est un secret du dépôt, jamais dans le code.

### Organisation

- `src/content` : les leçons (un fichier par thème).
- `src/core` : la logique pure (révision, composition d'une séance, correction), sans affichage.
- `src/platform` : la voix, le micro, le stockage, le bouton retour et le sens de l'écran du téléphone.
- `src/ui` : les écrans, les cartes, les textes et les styles.
- `tests` : les tests, qui suivent la même organisation.
- `android` : le projet Android généré par Capacitor.

## Licence

Ce projet est sous licence MIT (voir le fichier `LICENSE`).

La police Plus Jakarta Sans, embarquée dans l'appli, est sous licence SIL Open Font License 1.1 (voir `public/licences/PlusJakartaSans-OFL.txt`, aussi livré dans l'appli).

Le dossier `.claude/skills` contient une copie des skills Superpowers, eux aussi sous licence MIT
(voir `.claude/skills/LICENCE-superpowers.txt`). Ils servent à la méthode de travail, pas à l'appli.
C'est une copie d'un projet tiers gardée telle quelle : sa typographie (tirets longs compris) n'est pas celle du projet.

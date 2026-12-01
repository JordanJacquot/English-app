# English

Une appli Android pour apprendre l'anglais tout doucement, quand on part de zéro.

Elle est pensée pour une personne francophone, grande débutante en anglais et pas très à l'aise avec un téléphone :
gros texte, gros boutons, tout est expliqué en français avec des mots simples, et rien ne met jamais en échec.

## Ce que fait l'appli

- Une séance par jour d'environ 5 minutes, lancée par un seul gros bouton.
- Chaque mot et chaque phrase s'écoutent, à vitesse normale ou lente.
- On répète à voix haute, et l'appli dit si on a été comprise.
- Les mots déjà vus reviennent tout seuls au bon moment, sans rien régler.
- 30 leçons en 6 thèmes : premiers mots, se présenter, chiffres, jours et heure, au café et au restaurant, en voyage,
  discuter.
- Elle marche sans internet (sauf la reconnaissance de la voix, voir plus bas).
- Pas de publicité, pas de compte, pas d'argent, aucun message qui culpabilise.

## Les écrans

- **Accueil** : un gros bouton « Commencer » pour la séance du jour, un bouton « Aller plus loin », et deux liens
  discrets, « Mes mots » et « Réglages ». Les compteurs (mots appris, jours de présence) ne baissent jamais.
- **La séance** : des cartes, une par écran, avec une barre de progression et une croix pour arrêter (ce qui est fait
  reste acquis). On découvre des mots, on choisit la bonne traduction, on remet une phrase dans l'ordre, on la dit.
- **Aller plus loin** : le chemin des leçons. Pour qui veut avancer plus vite, on peut enchaîner autant de leçons qu'on
  veut, ou refaire une leçon déjà faite.
- **Mes mots** : tout ce qu'on a déjà vu, rangé par thème, avec un bouton pour écouter.
- **Réglages** : la taille du texte, la vitesse de la voix, les cartes où l'on parle, et un bouton « Tester le son ».

## Installer l'appli sur un téléphone Android

Il faut un téléphone Android 9 ou plus récent. L'installation se fait en quelques minutes, par la personne qui aide.

1. Sur le téléphone, ouvrir la page des versions du dépôt (la section « Releases », ou « Versions »), et choisir la
   version la plus récente.
2. Toucher le fichier qui se termine par `.apk` pour le télécharger.
3. Quand le téléphone prévient qu'un fichier de ce type peut être risqué, accepter de le garder.
4. Ouvrir le fichier téléchargé. Si le téléphone demande l'autorisation d'installer des applis de cette source, l'accorder
   (un réglage à cocher, puis revenir en arrière).
5. Toucher « Installer », puis « Ouvrir ».
6. Au premier essai du micro, accepter l'autorisation d'utiliser le micro.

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
- `src/platform` : la voix, le micro, le stockage et le bouton retour du téléphone.
- `src/ui` : les écrans, les cartes, les textes et les styles.
- `tests` : les tests, qui suivent la même organisation.
- `android` : le projet Android généré par Capacitor.

## Licence

Ce projet est sous licence MIT (voir le fichier `LICENSE`).

Le dossier `.claude/skills` contient une copie des skills Superpowers, eux aussi sous licence MIT
(voir `.claude/skills/LICENCE-superpowers.txt`). Ils servent à la méthode de travail, pas à l'appli.

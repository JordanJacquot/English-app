# English-app : conception de la première version

Date : 2026-12-01

## Intention

Permettre à une personne francophone, grande débutante en anglais et peu à l'aise avec un téléphone, d'apprendre
l'anglais seule, un peu chaque jour, avec plaisir. Elle veut pouvoir voyager, discuter, comprendre des bouts de films
et de chansons. L'appli doit donner envie de revenir le lendemain et ne jamais la mettre en échec.

## Buts

- Une séance par jour d'environ 5 minutes, lancée par un seul gros bouton.
- Tout est expliqué en français, en mots simples.
- Chaque mot et chaque phrase s'écoutent, à vitesse normale ou lente.
- L'utilisatrice répète à voix haute et l'appli lui dit si elle a été comprise.
- Les mots déjà vus reviennent tout seuls au bon moment, sans rien régler.
- L'appli marche sans internet (sauf la reconnaissance de la voix, voir Contraintes).
- Elle s'installe comme une vraie appli Android, sans passer par un magasin d'applis.

## Hors périmètre de la première version

- Conversation libre avec une IA, contenu généré en ligne.
- Compte, connexion, synchronisation entre appareils, sauvegarde en ligne.
- iPhone.
- Mise à jour automatique de l'appli : une nouvelle version s'installe à la main par la personne qui l'aide.
- Grammaire expliquée par des règles, conjugaison en tableaux.
- Classements, monnaie virtuelle, boutique.

## Ce qui serait un échec, même si tout fonctionne

- Un écran avec plusieurs choix où elle ne sait pas quoi toucher.
- Un message qui la culpabilise (série perdue, « tu as raté », compte à rebours, vies qui s'épuisent).
- Un texte petit, un bouton petit, un mot technique ou un mot anglais non traduit dans l'interface.
- Une étape bloquante : si le micro ou le son ne marche pas, la séance doit pouvoir continuer.
- Une publicité, une demande d'argent, une demande de données personnelles.
- Quoi que ce soit de personnel dans le dépôt, qui sera public.

## Contraintes

- Téléphone Android récent (Android 9 ou plus), écran de téléphone en mode portrait uniquement. Le téléphone visé est
  un Samsung récent (modèle exact inconnu) : les services Google y sont présents, donc la reconnaissance vocale
  existe ; la voix peut venir du moteur Samsung ou du moteur Google, et la voix anglaise peut ne pas être installée
  d'avance. L'APK d'essai « voix et micro » doit le vérifier et, si besoin, guider vers son installation.
- Le PC de développement a Node mais ni Java ni outils Android, et aucune fenêtre ne doit s'ouvrir pendant le travail :
  pas d'émulateur Android. Le fichier d'installation (APK) est donc fabriqué par GitHub Actions.
- Interface en français, sans aucun tiret long (ni demi-cadratin ni cadratin).
- Les leçons sont écrites d'avance et livrées dans l'appli (décision prise avec le demandeur).
- La voix anglaise est celle du téléphone (synthèse vocale d'Android). Sa qualité dépend du téléphone.
- La reconnaissance de la voix passe par le service du téléphone, qui demande en général internet et l'autorisation
  du micro.

## Approches envisagées

1. **Appli web emballée en appli Android (Capacitor). Retenue.** L'appli est écrite avec les techniques du web, puis
   emballée dans un APK. Elle se teste entièrement dans un navigateur à la taille d'un téléphone, sans émulateur, donc
   sans fenêtre et sans calcul lourd. La voix et le micro passent par des modules Capacitor qui utilisent les services
   natifs d'Android. Le même code pourra un jour servir pour une version web ou iPhone.
2. **Appli Android native (Kotlin).** La meilleure intégration au téléphone, mais impossible à voir et à essayer sur ce
   PC sans émulateur, donc impossible de vérifier l'interface avant de la livrer. Écartée pour cette raison.
3. **Site web à ajouter à l'écran d'accueil (PWA).** Le plus simple, et les mises à jour arrivent toutes seules. Mais
   ce n'est pas une vraie appli installée, la voix et le micro y sont moins fiables d'un téléphone à l'autre, et
   l'ajout à l'écran d'accueil est une manipulation peu claire. Écartée, mais l'approche 1 garde cette porte ouverte.

Le demandeur a laissé le choix technique au concepteur ; l'approche 1 est le choix du concepteur.

## Ce que voit l'utilisatrice

### Accueil

```
┌──────────────────────────────┐
│  Bonjour !                   │
│                              │
│  Tu as appris 42 mots        │
│  Tu es venue 6 jours         │
│                              │
│  ┌────────────────────────┐  │
│  │                        │  │
│  │      COMMENCER         │  │
│  │   la séance du jour    │  │
│  │                        │  │
│  └────────────────────────┘  │
│                              │
│  ┌────────────────────────┐  │
│  │     Aller plus loin    │  │
│  └────────────────────────┘  │
│                              │
│  Mes mots        Réglages    │
└──────────────────────────────┘
```

- Un gros bouton principal, un bouton secondaire « Aller plus loin ». Les deux liens du bas sont discrets.
- Si la séance du jour est déjà faite : « Bravo, c'est fait pour aujourd'hui ! », et le gros bouton devient
  « Continuer » : il lance une nouvelle séance complète, avec de nouveaux mots. Elle peut enchaîner autant de séances
  qu'elle veut dans la même journée.
- Les compteurs ne baissent jamais : nombre de mots appris, nombre de jours où elle est venue (un total, pas une série
  qui se casse).

### La séance du jour

Une séance enchaîne des cartes, une par écran, avec une barre de progression en haut et une croix pour arrêter
(ce qui est fait reste acquis).

1. **Révision** : jusqu'à 8 mots ou phrases déjà vus et arrivés à échéance.
2. **Nouveautés** : jusqu'à 4 mots ou phrases de la leçon en cours, s'il reste des leçons. Une leçon s'étale donc sur
   deux jours.
3. **Fin** : un écran de félicitations avec ce qu'elle a appris aujourd'hui.

La durée prime sur les quantités (choix du concepteur) : une séance vise 5 minutes et ne dépasse pas environ 20
cartes, cartes ratées qui reviennent comprises. Si la révision est chargée, on réduit les nouveautés du jour, jamais
l'inverse. Les 30 leçons représentent donc environ deux mois à raison d'une seule séance par jour, et beaucoup moins
pour qui enchaîne les séances ou passe par « Aller plus loin ».

Types de cartes :

- **Découvrir** (nouveautés seulement) : l'anglais en gros, la traduction française, une aide à la prononciation
  écrite « à la française » (par exemple « Thank you » : « fènk you »), un bouton pour écouter, un bouton tortue pour
  écouter lentement. Le son se joue tout seul à l'arrivée de la carte.
- **Reconnaître** : l'anglais est affiché et lu, elle choisit la bonne traduction parmi 3.
- **Écouter** : elle entend l'anglais sans le voir, elle choisit la bonne traduction parmi 3.
- **Traduire** : le français est affiché, elle choisit le bon anglais parmi 3.
- **Remettre dans l'ordre** (phrases seulement) : elle touche les mots anglais dans le bon ordre.
- **Dire** : elle touche le micro et répète. Si l'appli reconnaît la phrase : « Bien dit ! ». Sinon : « Presque,
  écoute encore » avec deux essais au plus, puis on passe sans pénalité. Un bouton « Je ne peux pas parler
  maintenant » saute les cartes Dire pour le reste de la séance.

Après une réponse : bonne, un message court et chaleureux ; fausse, la bonne réponse est montrée et lue, sans son
désagréable ni rouge agressif, et la carte reviendra plus loin dans la même séance.

### Aller plus loin

Demande du demandeur : les 5 minutes par jour sont un minimum confortable, pas un plafond. Une personne qui aime
apprendre doit pouvoir avancer aussi vite qu'elle veut, jusqu'à finir tout le programme en une semaine.

- L'écran montre le chemin : les 6 thèmes et leurs leçons, avec ce qui est fait, la leçon en cours, et la suite.
- Elle peut lancer la leçon suivante **en entier** (tous ses mots d'un coup, sans la limite de 4 nouveautés), autant
  de leçons qu'elle veut à la suite.
- Elle peut refaire une leçon déjà faite, pour le plaisir ou pour se rassurer. Refaire une leçon ne fait jamais
  baisser le niveau d'un mot.
- Les leçons se suivent dans l'ordre : la suivante s'ouvre quand la précédente est faite. Pas de saut, pour qu'une
  phrase ne contienne jamais de mot pas encore vu (choix du concepteur).
- Aucune limite par jour, aucun message qui freine. La fin de chaque séance propose simplement « Continuer » ou
  « C'est bon pour aujourd'hui ».
- Quand tout le programme est fini : un écran de félicitations, puis la séance du jour devient une séance de révision
  et « Aller plus loin » propose de refaire un thème au choix. De nouveaux thèmes arrivent par mise à jour de l'appli.

Conséquence pour la révision : les mots appris en avance entrent dans la révision automatique comme les autres. Après
une grosse journée, beaucoup de mots arrivent à échéance en même temps ; la séance du jour en prend toujours 8 au
plus, les plus anciens d'abord, et le reste attend sans rien perdre.

### Mes mots

La liste de ce qu'elle a déjà vu, rangée par thème, chaque ligne avec l'anglais, le français et un bouton pour écouter.
Aucun réglage, aucune note.

### Réglages

Trois réglages seulement, chacun en mots simples : taille du texte (normal, grand, très grand), vitesse de la voix
(normale, lente), activer ou non les cartes Dire. Plus un bouton « Tester le son ».

## Le contenu

- 30 leçons, en 6 thèmes de 5 leçons, dans cet ordre : Premiers mots ; Se présenter ; Chiffres, jours et heure ;
  Au café et au restaurant ; En voyage (aéroport, hôtel, demander son chemin) ; Discuter (famille, météo, goûts).
- 6 à 8 éléments par leçon, mots puis petites phrases utiles, soit environ 220 éléments.
- Chaque élément a : un identifiant stable, l'anglais, le français, l'aide à la prononciation, son type (mot ou
  phrase), et pour les phrases le découpage en mots.
- Les mauvaises réponses proposées sont prises parmi les autres éléments de la même leçon ou du même thème.
- Les leçons sont des fichiers de données séparés du code (un fichier par thème), pour pouvoir en ajouter sans toucher
  au programme. Les expressions de films et de chansons viendront dans un thème ajouté après la première version.
- Le constructeur écrit tout le contenu, puis le fait relire par un second relecteur (justesse de l'anglais, du
  français et de l'aide à la prononciation) avant de l'intégrer. Le demandeur peut le relire thème par thème s'il le
  souhaite, mais ce n'est pas une étape obligatoire (choix du concepteur).
- Anglais simple et courant, compréhensible partout ; quand le mot diffère entre anglais britannique et américain, on
  prend le plus répandu et on ne signale pas la différence.

## La révision automatique

Système à 5 niveaux (boîtes de Leitner) : un élément réussi monte d'un niveau, un élément raté retombe au niveau 1.
Délai avant la prochaine révision selon le niveau : 1, 2, 4, 8, 16 jours. Un élément au niveau 5 réussi est « su » et
revient tous les 30 jours. Une réponse compte comme ratée dès la première erreur sur la carte. Les cartes Dire ne
changent jamais le niveau : parler ne doit pas pouvoir faire perdre de terrain.

Si elle ne vient pas pendant plusieurs jours, la révision est limitée à 8 éléments par séance, les plus anciens
d'abord, sans message de reproche.

## Technique (choix du concepteur)

- TypeScript, construit avec Vite, sans gros cadre d'interface (le DOM directement, ou une bibliothèque très légère si
  le constructeur le juge utile).
- Capacitor pour l'emballage Android ; un module de synthèse vocale et un module de reconnaissance vocale de la
  communauté Capacitor. Derrière une petite interface « voix » qui a aussi une version navigateur (API vocales du
  web), pour que l'appli se teste dans un navigateur.
- La progression est enregistrée sur le téléphone seulement (stockage local de l'appli). Aucune donnée ne sort du
  téléphone, à part la voix envoyée au service de reconnaissance du téléphone quand elle utilise le micro.
- La logique (révision, composition d'une séance, correction) est du code pur, séparé de l'affichage, pour être testée
  sans téléphone.
- GitHub Actions : à chaque envoi, tests et construction de la partie web seulement. L'APK n'est fabriqué, signé et
  joint à une version publiée que lorsque le demandeur décide de publier une version.
- La clé de signature est créée une seule fois par le constructeur, posée en secret GitHub, jamais dans le dépôt. Une
  copie de secours est remise au demandeur dans un dossier hors du dépôt : si la clé est perdue, une mise à jour
  oblige à désinstaller l'appli et la progression est perdue (choix du concepteur).
- **Première étape de construction : un APK d'essai minimal « voix et micro »**, à essayer sur le vrai téléphone avant
  d'écrire le reste. S'il n'y a pas de voix anglaise correcte, on livre des sons enregistrés dans l'appli à la place
  de la voix du téléphone ; si la reconnaissance vocale n'existe pas sur ce téléphone, les cartes Dire sont retirées.
  L'interface « voix » est conçue pour permettre ces deux replis sans toucher au reste.
- Dépôt public sous licence MIT.

## Vérification

- Tests automatiques sur la logique : niveaux et délais de révision, composition d'une séance (révision puis
  nouveautés, limites), choix des mauvaises réponses, comparaison tolérante de ce qui est dit (majuscules,
  ponctuation, apostrophes).
- Test automatique du contenu : chaque élément est complet, les identifiants sont uniques, aucun tiret long, chaque
  leçon a 6 à 8 éléments.
- Essai de chaque écran dans un navigateur à la taille d'un téléphone, avec des captures.
- Essai sur un vrai téléphone Android par le demandeur avant de le donner à l'utilisatrice : son, micro, taille du
  texte. C'est le seul endroit où la voix réelle du téléphone peut être jugée.

## Laissé au constructeur

- L'organisation des fichiers, le nom exact des modules Capacitor, le format précis des fichiers de leçons.
- L'aspect visuel : couleurs claires et chaleureuses, fort contraste, texte de base d'au moins 20 px, boutons d'au
  moins 56 px de haut. Pas de thème repris d'un autre projet.
- Les textes d'encouragement, variés et sobres.
- L'icône de l'appli.

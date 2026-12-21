# FishEye

J’ai développé ce site pour le parcours front-end d’OpenClassrooms. On peut parcourir six portfolios, trier les photos et vidéos, ouvrir un média en plein écran et tester le formulaire de contact.

[Voir la démo GitHub Pages](https://drgyz.github.io/Front-End-Fisheye-main/)

![L’annuaire des photographes](docs/screenshots/directory.webp)

[Voir une page portfolio](docs/screenshots/portfolio.webp)

« Chercher une œuvre » explore les six portfolios, quelle que soit la spécialité affichée. Essayez « lac », « mariage Mimi », « sport » ou « vidéo montagne ». Entrée place le focus sur le premier résultat. Les flèches haut et bas parcourent les œuvres. Depuis le premier lien, la flèche haut revient au champ de recherche. Chaque lien ouvre l’œuvre directement. Précédent retrouve la liste et le dernier lien choisi. Seuls les identifiants publics des œuvres sont ajoutés à l’historique, jamais la saisie. Les mots sont comparés sans accents. À partir de quatre lettres, on peut saisir le début d’un mot.

![Deux photos de lac trouvées chez deux photographes](docs/screenshots/recherche.jpg)

Les 59 descriptions françaises portent sur les photos ou les affiches des vidéos. Les titres originaux restent visibles. Les séries proviennent des noms de fichiers du catalogue.

Dans la visionneuse, maintenez une flèche pour parcourir les œuvres. La barre d’adresse regroupe les changements rapides, tandis que « Copier le lien » vise toujours l’œuvre affichée. Fermer la visionneuse retire le paramètre de l’œuvre.

## Lancer le projet

Le site utilise HTML, CSS et JavaScript. Il peut être servi directement depuis la racine du dépôt.

```sh
python -m http.server 5173 --bind 127.0.0.1
```

Ouvrez [localhost:5173](http://localhost:5173).

Avant d’afficher les portfolios, le site vérifie les artistes, les médias et les identifiants des œuvres. Une fiche incomplète ou une référence en double permet de réessayer le chargement depuis la même adresse.

La grille et la visionneuse indiquent la date et le prix de chaque œuvre. Les dates suivent le format `AAAA-MM-JJ` ou `AAAA-MM`. Pour « 8 Rows » et « Tricks in the air », le catalogue d’origine indiquait le 30 février. Seuls le mois et l’année ont été conservés. Dans le tri décroissant, une date au mois près suit les jours connus du même mois.

## Composer une planche de références

Ouvrez le portfolio de Mimi Keel, filtrez les photos et ouvrez « Lonesome ». Ajoutez cette photo au projet, puis utilisez les flèches pour choisir deux autres références.

![Lonesome de Mimi Keel dans la visionneuse, avec trois références sélectionnées](docs/screenshots/selection.jpg)

Dans la visionneuse, le bouton « + Projet » ajoute l’œuvre à la même sélection que les boutons de la grille. Une nouvelle pression la retire. Le récapitulatif et le fichier texte contiennent un lien par œuvre choisie. Dès deux œuvres, le lien « Revoir la sélection complète » reconstitue aussi la planche dans le même ordre. Au retour ou à l’actualisation, la page retrouve l’ordre et les retraits dans l’historique de cette visite. Seuls les identifiants des œuvres y sont inscrits pour la sélection, sans les notes ni le formulaire. L’adresse reçue conserve la planche d’origine. Pour partager la sélection à jour sans remplir le formulaire, ouvrez « Partager la sélection » puis copiez le lien proposé. Le bouton de copie dans la visionneuse partage uniquement l’œuvre affichée. Les liens ne reprennent que les identifiants du photographe et des œuvres. Les coordonnées restent dans le texte du projet.

Sans sélection, l’impression depuis le navigateur liste les œuvres affichées, avec leurs dates et leurs prix. Le formulaire et le brouillon sont exclus de toute impression, même si la fenêtre de contact est ouverte.

« Imprimer la planche » rassemble les références dans l’ordre choisi, avec leur titre, leur date, leur type et leur prix. La planche utilise les aperçus WebP, y compris les images fixes des vidéos. Le formulaire de contact et le lien de partage restent hors de la planche. Les en-têtes et pieds de page du navigateur peuvent inclure l’adresse du portfolio.

« Revoir la sélection » ouvre uniquement les références du projet, dans l’ordre où vous les avez ajoutées. Même après un changement de filtre ou de tri, vous pouvez les parcourir ensemble. Si vous retirez une œuvre par erreur, vous pouvez la rétablir avant de fermer la visionneuse.

### Préparer une demande avec des références

« Ajouter au projet » rassemble les œuvres dans une planche de références. Changez de filtre ou de tri, puis ouvrez « Préparer ma demande » pour retrouver les titres dans le formulaire. Les références sont indépendantes des mentions J’aime et restent en mémoire uniquement sur la page courante. Aucun message n’est envoyé.

Le formulaire indique les champs à corriger en français et place le focus sur le premier. Il propose une relecture modifiable et un téléchargement volontaire en texte brut. Le fichier inclut les coordonnées saisies, le message et les références. Fermer la fenêtre ou quitter la page efface les champs et l’aperçu. Le site ne conserve pas de copie et ne transmet rien au photographe.

Dans la demande, « Annoter les références » permet de décrire le cadrage, la lumière ou un détail par œuvre. Les notes suivent chaque titre dans le texte téléchargé. Elles restent absentes des liens et de la planche imprimée. Fermer efface les notes avec le reste du brouillon.

Un clic accidentel autour du formulaire laisse le brouillon ouvert dès qu’un champ contient du texte. Le bouton de fermeture et Échap effacent toujours les coordonnées et le message.

### Partager une œuvre

Ouvrir un média et utiliser « Copier le lien » ou copier l’adresse du navigateur. Le paramètre `oeuvre` suit les flèches et les vignettes. Le rechargement retrouve le tri, la densité et le filtre de cette visite. Si le filtre masque l’œuvre demandée, la galerie affiche tous les médias. Un lien partagé ouvre l’œuvre dans le portfolio complet, avec le tri par défaut. Échap retire le paramètre et rend le focus à la carte. Un identifiant inconnu laisse la galerie accessible.

L’en-tête indique le nombre de photographes et d’œuvres de la spécialité choisie, y compris sur mobile. Depuis l’annuaire, une vignette change l’aperçu. Le grand aperçu ouvre directement l’œuvre tandis que le nom et le bouton ouvrent le portfolio. Le lien de retour « Photographes » conserve la catégorie, retrouve l’aperçu ouvert depuis l’annuaire et replace le focus sur le nom. Sur la planche, les flèches gauche et droite changent l’aperçu, Début et Fin rejoignent le premier et le dernier cadre. En cas de refus du presse-papiers, le lien de l’œuvre apparaît sélectionné pour une copie manuelle.

## Dans le code

- « Tarif journalier croissant » classe les photographes de la spécialité choisie selon le coût d’une journée. Appuyez à nouveau pour retrouver l’ordre éditorial. Le retour depuis un portfolio garde ce tri. Les prix des œuvres sont distincts du tarif du photographe.
- Dans l’annuaire, les cartes chargent leur portrait et leurs trois aperçus à l’approche de l’écran. Chaque photographe a une sélection de photos. On peut la parcourir avec les miniatures, les flèches ou en glissant sur l’image. Les miniatures WebP ont leur propre taille pour éviter de charger les grandes images à l’avance.
- La galerie plein écran et le formulaire utilisent des boîtes de dialogue natives. La galerie se parcourt avec les flèches, les touches Début et Fin ou les miniatures. Faites glisser les photos horizontalement pour avancer ou reculer. Une seule vignette reçoit la tabulation, les flèches permettent de parcourir la bande. Les vidéos conservent leurs commandes natives. Pendant le chargement d’une photo, la visionneuse affiche son aperçu WebP en conservant le cadrage. Si la photo originale est indisponible, la galerie tente un aperçu. En cas d’échec, « Réessayer » recharge uniquement l’œuvre en cours et conserve les références sélectionnées. Même sur un écran haute densité, l’annuaire et la grille utilisent des aperçus WebP. Seule l’ouverture de la visionneuse demande l’original. Les aperçus de la grille se chargent à l’approche de la zone visible. La grille et la visionneuse indiquent la durée arrondie et le poids des vidéos. Le lecteur demande au navigateur d’attendre la lecture pour charger le MP4 (`preload=none`). Si vous remplacez un fichier, actualisez `seconds` et `bytes` dans le catalogue. Changer d’œuvre ou fermer la visionneuse interrompt la lecture et libère la source vidéo. Si le chargement cale avant la première image, on peut réessayer ou attendre la reprise automatique. Si le fichier est inaccessible, son image d’aperçu reste visible avec un bouton de nouvelle tentative.
- Vous pouvez aimer une œuvre depuis sa carte ou la visionneuse. Les deux boutons et le total du portfolio sont synchronisés, même pendant la revue de la planche. Les mentions J’aime sont conservées pendant le tri. Vos ajouts disparaissent au rechargement. Le formulaire valide les champs dans le navigateur.

Si le chargement du catalogue échoue, « Réessayer » relance la lecture sans perdre la catégorie ou le lien vers une œuvre.

Le catalogue se trouve dans `data/photographers.json`. Les pages et interactions sont dans `scripts/`, les aperçus dans `assets/previews/` et les fichiers plein écran dans `assets/photographers/`.

Les polices variables Newsreader, Plus Jakarta Sans, JetBrains Mono proviennent de Fontsource 5.3.1 (sous-ensemble latin). Les fichiers WOFF2 et leurs licences SIL OFL 1.1 sont dans `assets/fonts/`. Le navigateur charge les polices depuis le site.

## Vérifier en local

Pour lancer ESLint et vérifier les chemins des fichiers du catalogue, utilisez Node.js 24.

```sh
npm ci
npm run verify
```

## Ordre des références

Une sélection partielle est signalée à l’ouverture. Les références absentes du portfolio et les doublons sont écartés. Le champ de partage conserve les œuvres disponibles dans l’ordre du lien.

À partir de deux œuvres, ouvrez « Modifier l’ordre ». Les flèches permettent de monter ou descendre chaque œuvre au clavier ou au toucher. Le lien de la sélection, la planche imprimable, la prochaine relecture et le texte de la demande reprennent ce même ordre. Le tri de la galerie reste indépendant.

## Parcours navigateur facultatif

Avec Node.js 24, depuis la racine du dépôt, Playwright vérifie le parcours à 320 et 1366 px sans serveur ni requêtes externes. Le moteur de test reste séparé de l’application.

```sh
npm install --prefix qa --no-save --package-lock=false playwright-core@1.66.1
node qa/node_modules/playwright-core/cli.js install chromium --only-shell
node qa/browser.cjs
```

Pour contrôler aussi l’accessibilité de cinq écrans à chaque largeur de bureau, ajoutez `axe-core@4.13.0` à la commande d’installation de Playwright et lancez `node qa/browser.cjs chromium --axe`. Un échec indique la règle et les éléments concernés. Ces contrôles automatiques ne remplacent pas un essai au clavier et au lecteur d’écran.

Si Chromium est déjà installé, définissez `CHROMIUM_PATH` avec le chemin de son exécutable et ignorez la commande d’installation du navigateur.

Pour exécuter le même parcours dans Firefox ou WebKit, installez les moteurs souhaités après Playwright.

```sh
node qa/node_modules/playwright-core/cli.js install firefox webkit
node qa/browser.cjs firefox
node qa/browser.cjs webkit
```

Chromium génère en mémoire des PDF A4 et Letter pour la liste du portfolio et la planche de références. Le test vérifie la pagination des exemples avec des marges de 12 mm. Les résultats peuvent varier selon les réglages de l’imprimante.

Le test utilise les fichiers locaux. Chromium vérifie aussi un parcours tactile émulé à 360 pixels de largeur. Les vérifications sur les moteurs de bureau ne couvrent pas les appareils mobiles réels. Sous Windows, WebKit ignore certains liens avec Tab. Le test place alors directement le focus sur ces liens.

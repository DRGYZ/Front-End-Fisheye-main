# FishEye

J’ai développé ce site pour le parcours front-end d’OpenClassrooms. On peut parcourir six portfolios, trier les photos et vidéos, ouvrir un média en plein écran et tester le formulaire de contact.

[Voir la démo GitHub Pages](https://drgyz.github.io/Front-End-Fisheye-main/) · [Guide détaillé](docs/guide.md) · [Tests navigateur](qa/README.md)

![Annuaire des photographes et triptyques de Mimi Keel et Ellie-Rose Wilkens](docs/screenshots/accueil.jpg)

## Lancer le projet

Le site utilise HTML, CSS et JavaScript. Il peut être servi directement depuis la racine du dépôt.

```sh
python -m http.server 5173 --bind 127.0.0.1
```

Ouvrez [127.0.0.1:5173](http://127.0.0.1:5173).

## Retrouver une œuvre

Dans **Chercher une œuvre**, choisissez la vignette **Lac** ou saisissez « lac ». Entrée place le focus sur le premier résultat. Les flèches permettent de passer d’une photo à l’autre. Ouvrez le lien choisi pour voir le portfolio à cet endroit.

![Deux photos de lac trouvées chez deux photographes](docs/screenshots/recherche.jpg)

## Composer une planche de références

Ouvrez le portfolio de Mimi Keel, filtrez les photos et ouvrez « Lonesome ». Ajoutez cette photo au projet, puis utilisez les flèches pour choisir deux autres références.

Dans « Organiser la planche », utilisez les flèches pour déplacer une œuvre ou « En tête » pour la placer directement en première position. Les annotations restent dans la demande à télécharger. Aucune demande n’est envoyée par le site.

[Voir une page portfolio](docs/screenshots/photographe.jpg)

Lorsque le navigateur signale l’économie de données, la galerie affiche les aperçus. « Voir l’original » charge la photo en pleine résolution pour cette vue seulement. Le changement de photo réactive les aperçus.

Le catalogue se trouve dans `data/photographers.json`. Les pages et interactions sont dans `scripts/`, les aperçus dans `assets/previews/` et les fichiers plein écran dans `assets/photographers/`.

## Vérifier en local

Pour lancer ESLint et vérifier les chemins des fichiers du catalogue, utilisez Node.js 24.

```sh
npm ci
npm run verify
```

# FishEye · Tests navigateur

[Retour au projet](../README.md)

Avec Node.js 24, depuis la racine du dépôt, Playwright vérifie le parcours à 320 et 1366 px sans serveur ni requêtes externes. Le moteur de test reste séparé de l’application.

```sh
npm install --prefix qa --no-save --package-lock=false playwright-core@1.66.1
node qa/node_modules/playwright-core/cli.js install chromium --only-shell
node qa/browser.cjs
```

Le parcours réduit les animations par défaut. Pour tester avec les animations habituelles, lancez `node qa/browser.cjs chromium --motion`. Dans les deux modes, le test change aussi la préférence en cours de navigation et vérifie la transition de la miniature du photographe.

Pour contrôler aussi l’accessibilité de huit écrans à chacune des deux largeurs, ajoutez `axe-core@4.13.0` à la commande d’installation de Playwright et lancez `node qa/browser.cjs chromium --axe`. Un échec indique la règle et les éléments concernés. Ces contrôles automatiques ne remplacent pas un essai au clavier et au lecteur d’écran.

Le parcours vérifie que l’annulation d’un retrait rétablit l’ordre de la planche et son lien. Dans le diptyque, il inverse les deux œuvres, suit leur lien partagé et contrôle que fermer la fenêtre laisse la sélection accessible. Un paramètre de vue répété ne doit pas ouvrir la fenêtre automatiquement.

Si Chromium est déjà installé, définissez `CHROMIUM_PATH` avec le chemin de son exécutable et ignorez la commande d’installation du navigateur.

Pour exécuter le même parcours dans Firefox ou WebKit, installez les moteurs souhaités après Playwright.

```sh
node qa/node_modules/playwright-core/cli.js install firefox webkit
node qa/browser.cjs firefox
node qa/browser.cjs webkit
```

Chromium génère en mémoire des PDF A4 et Letter pour la liste du portfolio et la planche de références. Le test vérifie la pagination des exemples avec des marges de 12 mm. Les résultats peuvent varier selon les réglages de l’imprimante.

Le test double aussi la taille de police racine et vérifie que les champs de nom et prénom du formulaire de contact ne provoquent pas de défilement horizontal.

Chaque moteur vérifie aussi un parcours tactile à 360 px. Pour exécuter ce parcours seul, lancez `node qa/browser.cjs webkit --touch` ou remplacez `webkit` par `chromium` ou `firefox`. Firefox simule les gestes sur une fenêtre de bureau. Chromium et WebKit utilisent la fenêtre mobile émulée. Les vérifications sur les moteurs de bureau ne couvrent pas les appareils mobiles réels. Sous Windows, WebKit ignore certains liens avec Tab. Le test place alors directement le focus sur ces liens.

## Cadrage des miniatures

Avec le même Chromium, lancez `node qa/thumbnails.cjs` pour contrôler les dimensions de chaque aperçu et de sa miniature. Après remplacement d’un aperçu, renseignez sa largeur et sa hauteur dans `previewSize` puis lancez `node qa/thumbnails.cjs --write` pour régénérer les miniatures des œuvres. Le côté long mesure 192 pixels. Le script laisse les portraits des photographes et les fichiers originaux intacts.

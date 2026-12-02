# Éditions du Phare : pilotage de production

Une application de formation : un trinôme pilote la production numérique d'un livre, du choix du format jusqu'à la gestion d'un incident après la sortie. À chaque phase, il prend une décision et la justifie, puis un événement bouscule son plan. Deux jauges suivent le budget et les jours de marge avant l'échéance du distributeur, recalculés en jours ouvrés.

## Utilisation

- `index.html` est le poste des trinômes. Chaque phase s'ouvre avec un code donné par le formateur.
- `formateur.html` est le poste du formateur : l'horloge de la séance, les codes à projeter, les apports, et la vue comparée des rapports exportés par les trinômes.

Le site est statique et fonctionne sans serveur, y compris en ouvrant `index.html` directement depuis le disque. Il exige un navigateur récent (Firefox, Chrome ou Edge), car il déchiffre ses phases dans le navigateur. La progression est enregistrée dans le navigateur du poste.

## Contenu

Les phases sont chiffrées dans `data/phare.js` : le scénario n'est pas lisible sans les codes. Ce fichier est produit par un outil séparé ; il ne se modifie pas à la main.

## Accessibilité

Le site propose un lien d'évitement, une navigation complète au clavier, des annonces pour les lecteurs d'écran, des formulaires étiquetés et des contrastes de niveau AA.

# Les maquettes

Une maquette essaie une manière de voir et de parcourir le code, avant d'en faire une vue d'Ariane.
Chacune lit un modèle écrit par `extract/`, et en fait une page autonome par `--page`.

La table à cartes, essayée ici d'abord, est devenue la page de l'application : voir [`web/`](../web/).

| Page | Ce qu'elle montre |
| :--- | :--- |
| [`deroule/`](deroule/) | l'ancienne page d'Ariane : le déroulé en rangs, et les phases de `faust -time` avec leurs temps. Elle servira de nouveau à l'étape de l'exécution |

## Les touches du déroulé

| Geste | Clavier | Manette |
| :--- | :--- | :--- |
| avancer, reculer dans le rang | → et ← | croix ou levier |
| descendre, remonter | ↓ et ↑ | croix ou levier |
| montrer ou masquer les lignes | Entrée | bouton A |
| défaire, refaire un déplacement | précédent et suivant du navigateur | boutons B et Y |
| marqueur suivant, précédent (pourquoi manquant ; phase au temps non nommé) | N et Maj+N | gâchettes droite et gauche |
| chercher une fonction, ou un mot d'un pourquoi | / | — |
| marquer « il manque un commentaire » | C | bouton X |
| la liste à commenter, et son export | L | — |
| largeur égale ou proportionnelle au temps (phases) | T | — |

Un clic sur une boîte, un ancêtre, un élément du comment ou un nom souligné dans les lignes est
un saut, que le précédent du navigateur défait. La position est dans l'adresse de la page, comme
le chemin des pas depuis l'entrée.

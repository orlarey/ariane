# Les maquettes

Une maquette essaie une manière de voir et de parcourir le code sur un bout du compilateur, avant
d'en faire une vue d'Ariane. Chacune lit le même modèle du code (`ariane-model/1`, écrit par
`extract/codemodel.py`), souvent restreint à une tranche par `--entry`, et en fait une page
autonome par `--page`.

| Maquette | Ce qu'elle essaie |
| :--- | :--- |
| [`pile/`](pile/) | la pile de cartes : un parcours simulé, pas à pas, comme dans un débogueur, avec la vue d'ensemble que le débogueur n'a pas |

## La pile de cartes

Chaque fonction en cours est une carte, avec toutes ses lignes. Quand la fonction courante en
appelle une autre, la carte de l'appelée se pose sur celle de l'appelante, comme une page imprimée
sur une autre, un peu décalée vers la droite et vers le bas ; elle arrive par la droite, comme
apportée à la main : soulevée, elle glisse au-dessus de la pile, ralentit et se pose (0,65 s). Une
carte fermée repart de même vers la droite. L'appelante reste entière dessous, telle qu'on l'a
laissée. La bande du haut de chaque carte
reste visible : la fonction, la ligne où elle s'est arrêtée, sa progression. La pile dit d'où
l'on vient, et la barre de chaque carte ce qui lui reste à faire. Une carte du dessous remonte
entière tant que le pointeur reste sur sa bande du haut, et un clic y ramène ; la croix de la
carte du dessus la ferme, comme ↑.

Sortir d'une fonction, par ↑, par la croix, par → après son dernier pas ou par un clic sur une
carte du dessous, ramène toujours dans l'appelante telle qu'on l'a laissée, sur la ligne de
l'appel, comme un débogueur qui finit une fonction : l'appel y est marqué « ✓ parcouru », → passe
au pas suivant et ↓ y entre de nouveau. Il n'y a pas d'état « fin de fonction » ; une fonction
sans appel montre ses lignes sans curseur. La lecture automatique n'entre pas de nouveau dans un
appel parcouru.

**La table.** La pile est le parcours ; elle n'est qu'une manière de ranger les cartes sur la
table. Glisser la bande d'une carte hors de la pile (celle du dessus ou une du dessous), ou presser
P pour la carte du dessus, en pose une copie sur la table : elle reste où on la lâche, telle
qu'était la carte à ce moment, comme une référence à lire à côté de la pile. Pour voir d'où l'on
vient, on glisse la bande de l'appelante à droite : l'appelante et l'appelée se lisent côte à
côte. Une copie se déplace par sa bande, se redimensionne par son coin, passe devant d'une touche
et se ferme par sa croix ; l'en-tête les retire toutes. Rien de cela ne change le parcours : les
appels d'une copie ne sont pas des liens, et fermer une copie n'est pas sortir d'une fonction. Un
clic sans glisser sur la bande d'une carte du dessous y ramène, comme avant. Les copies sont
gardées au rechargement.

**Les commentaires à part.** Le pourquoi d'une fonction, le commentaire qui va avec elle, est un
post-it collé en haut de sa carte, toujours visible (rose quand il manque). Par défaut, une carte montre le code seul : les lignes qui ne sont que
commentaire et les commentaires de fin de ligne sont ôtés, et les lignes vides qu'ils laissent se
réduisent à une. Les numéros restent ceux du fichier : un saut dit qu'un commentaire a été ôté. Un
bloc de lignes de commentaire va avec la ligne de code qui le suit (ce dont il parle), un
commentaire de fin de ligne avec sa ligne ; une ligne qui a des commentaires est marquée ❝ dans la
marge. La bulle de la ligne du curseur s'affiche d'elle-même, à droite de la carte, reliée à la
ligne par des pointillés (sous la ligne quand celle-ci est trop longue) ; le pointeur sur une autre
ligne montre la sienne. Une ligne qui continue une instruction montre les commentaires du début de
l'instruction. Dans la bulle, les lignes qui se suivent sont rejointes en paragraphes, et une ligne
qui se lit comme du code (finie par `;`, `{` ou `}`) est gardée telle quelle. La touche B (ou le
bouton de l'en-tête) remet les commentaires dans le code, pour comparer.

Seules les cinq dernières cartes sont montrées. Les plus profondes restent sous la cinquième,
dont le bord dessine leur tranche (un trait par carte, trois au plus) et dont la bande dit leur
nombre, « + 3 cartes dessous » ; le pointeur sur ce nombre donne leurs noms. En bas, le parcours
dessine tout le chemin déjà fait, dans le temps, comme un graphe de flammes : un clic y ramène.

Le parcours suit le texte, pas une exécution. Un pas est un appel à une fonction du modèle, dans
l'ordre du texte ; les conditions qui le gardent sont montrées, pas évaluées. Un appel virtuel
sur l'objet lui-même est résolu comme le fait le C++, par la classe de l'objet, quand le parcours
la connaît : la classe de la méthode choisie pour un appel virtuel, ou celle d'un constructeur.
Sinon le lecteur choisit la méthode ; la maquette ne devine rien. Le parcours exécuté viendra de
l'instrumentation (étape 3 du plan) et pourra se rejouer dans la même pile.

| Geste | Clavier | Manette |
| :--- | :--- | :--- |
| pas suivant ; après le dernier, retour dans l'appelante, sur la ligne de l'appel | → | croix à droite |
| entrer dans l'appel du curseur | ↓ | croix en bas |
| sortir de la fonction : retour sur la ligne de l'appel | ↑, ou la croix × de la carte | croix en haut |
| revenir d'un pas dans le temps, rejouer | ← et Maj+→ | croix à gauche, bouton Y |
| lecture automatique | Espace | bouton A |
| profondeur de la lecture automatique | + et − | gâchettes |
| choisir la méthode d'un appel virtuel | 1 à 9, ou ↑ ↓ et Entrée | — |
| commentaires en bulles ou dans le code | B | — |
| copie d'une carte sur la table | glisser sa bande hors de la pile, ou P (carte du dessus) | — |
| retirer une copie, toutes les copies | sa croix ×, « les retirer » dans l'en-tête | — |

Un clic sur un nom souligné va à ce pas et y entre ; un clic sur une carte du dessous sort
jusqu'à elle.

Construire la maquette sur le compilateur ocpp (l'index vient de `extract/codeindex.py`) :

```bash
python3 extract/codemodel.py --index index.json --root FAUST --entry compileOCPP --page maquettes/pile/index.html --out ocpp.json --html pile-ocpp.html
```

La maquette peut aussi lire son modèle à côté d'elle : servir `maquettes/pile/` avec le modèle
copié en `model.json` (c'est ainsi qu'elle tient dans un artefact de claude.ai).

Son juge, `tests/pile.js`, vérifie qu'un parcours au hasard est défait en remontant le temps et
se rejoue au même endroit, que sortir d'une fonction (↑, la croix, ou → après le dernier pas)
ramène l'appelante sur la ligne de l'appel, marqué parcouru, que cinq cartes au plus sont
montrées et les autres comptées, qu'aucun commentaire n'est perdu quand on les met à part (chaque
ligne de commentaire de chaque corps va avec une ligne de code, chaque ligne qui en a est marquée,
la bulle du curseur paraît quand sa ligne en a, et B redonne toutes les lignes), qu'une copie
posée sur la table (bande glissée, ou P) laisse le parcours tel qu'il était, comme un clic sur un
appel d'une copie et le retrait des copies, qu'un clic sur la bande d'une carte du dessous y
ramène toujours, et qu'une longue lecture automatique ne lève pas d'erreur.

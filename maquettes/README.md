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
carte du dessus la ferme, comme Échap.

**Lire et avancer.** Le curseur de la carte du dessus est une ligne, surlignée en jaune, et l'appel
qui est sur cette ligne (le premier de la ligne, ou celui où en est la fonction s'il y est). ↑ et ↓
le mènent d'une ligne montrée à la suivante (en bulles, les lignes de commentaire sont sautées) :
c'est une manière de lire, pas un pas du parcours ; le temps ne bouge pas, et le curseur revient
sur l'appel en cours au prochain mouvement dans le temps. ← et → vont à l'appel précédent ou
suivant à partir de la ligne du curseur, et d'un appel au suivant sur une ligne qui en a
plusieurs : c'est un pas, gardé dans le temps. Au premier et au dernier appel, la carte tressaille
et rien ne bouge. Entrée entre dans l'appel de la ligne ; sur une ligne sans appel, rien. ⌘Z
(Ctrl+Z) remonte le temps d'un mouvement, ⌘⇧Z (Ctrl+Maj+Z) le rejoue.

Sortir d'une fonction, par Échap, par la croix ou par un clic sur une carte du dessous, ramène
toujours dans l'appelante telle qu'on l'a laissée, sur la ligne de l'appel, comme un débogueur
qui finit une fonction : l'appel y est marqué « ✓ parcouru », → passe à l'appel suivant et Entrée
y entre de nouveau. Il n'y a pas d'état « fin de fonction » ; une fonction sans appel n'a que des
lignes à parcourir. La lecture automatique sort d'une fonction après son dernier appel, et n'entre
pas de nouveau dans un appel parcouru.

**La table : plusieurs piles.** Chaque fonction en cours a une carte, et une seule. Les cartes
forment des piles sur la table, qui se déduisent de deux choses tenues à part :

- le parcours S = f₀ … fₙ, la pile des appels, qui change dans le temps ;
- la disposition L, ce que le lecteur a arrangé : pour certaines cartes a, une position L(a),
  « les appels de a s'ouvrent ici ».

En remontant S de f₀ à fₙ, une nouvelle pile commence après chaque carte qui a une position, et
elle est posée à cette position. Si la carte courante fₙ en a une, c'est une place vide, dessinée en
pointillés, qui attend son prochain appel. Une seule règle de pose en découle : la carte d'un appel
se pose sur la carte qui l'appelle, ou à la place des appels de celle-ci. Il n'y a pas de cas
particulier, et l'affichage ne dépend que de (S, L). Une pile est une suite d'appels ; un fil (le
fil d'Ariane) relie chaque pile à la ligne de l'appel, dans la carte d'où elle vient.

| Geste | Effet sur le parcours S | Effet sur la disposition L |
| :--- | :--- | :--- |
| Entrée : entrer, depuis a | on ajoute l'appelée c | rien : c se pose sur a, ou à la place L(a) |
| Échap : sortir de c, appelée par a | c est retirée | rien : si c était seule sur sa pile, il reste la place vide L(a) |
| glisser la bande de c, appelée par a | rien | L(a) devient l'endroit où on la lâche : c part avec les cartes posées sur elle, comme au solitaire |
| glisser la bande de f₀ | rien | la première pile se déplace |
| lâcher une pile sur la bande de la carte d'où elle vient | rien | L(a) est retiré : la pile se remet sur a |
| × d'une place vide | rien | L(a) est retiré |
| R, « ranger » dans l'en-tête | rien | L est vidée : une seule pile, à sa place de départ |

Il en découle que :
- il y a exactement une carte par fonction en cours, et aucune autre ;
- chaque carte est posée sur celle qui l'appelle, ou commence une pile ;
- la carte courante est toujours la carte du dessus de la dernière pile ;
- déplacer des cartes ne change jamais le parcours ;
- L est indexée par l'identité des cartes : remonter le temps retrouve les piles telles qu'elles
  étaient, et une position dont la carte n'est plus en cours est ignorée.

Une pile à part prend, en sortant de la pile, une largeur d'au moins 480 px, pour qu'on lise deux
cartes côte à côte. La carte du dessus d'une pile à part se redimensionne par son coin, et toute la
pile prend sa taille. Comme dans la première pile, une pile montre ses cinq dernières cartes et
compte les autres. Un clic sur la bande de la carte du dessus d'une pile qui n'est pas la
dernière y ramène, et ses appels n'y sont pas des liens. Une pile touchée passe devant les autres.
La disposition est gardée au rechargement.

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
| ligne précédente, ligne suivante (le temps ne bouge pas) | ↑ ↓ | croix en haut, en bas |
| appel précédent, appel suivant (au premier et au dernier, rien ne bouge) | ← → | croix à gauche, à droite |
| entrer dans l'appel de la ligne | Entrée | bouton A |
| fermer la carte : retour dans l'appelante, sur la ligne de l'appel | Échap, ou la croix × de la carte | bouton B |
| revenir d'un mouvement dans le temps, le rejouer | ⌘Z et ⌘⇧Z (Ctrl+Z et Ctrl+Maj+Z) | boutons X et Y |
| lecture automatique | Espace | Start |
| profondeur de la lecture automatique | + et − | LB et RB |
| choisir la méthode d'un appel virtuel | 1 à 9, ou ↑ ↓ et Entrée ; Échap y renonce | croix en haut, en bas, et A ; B y renonce |
| commentaires en bulles ou dans le code | B | — |
| une pile à part, la déplacer, la remettre sur sa carte | glisser une bande (voir la table plus haut) | — |
| une seule pile | R, « ranger » dans l'en-tête | — |

Un clic sur un nom souligné entre dans cet appel ; un clic sur une carte du dessous sort
jusqu'à elle.

Construire la maquette sur le compilateur ocpp (l'index vient de `extract/codeindex.py`) :

```bash
python3 extract/codemodel.py --index index.json --root FAUST --entry compileOCPP --page maquettes/pile/index.html --out ocpp.json --html pile-ocpp.html
```

La maquette peut aussi lire son modèle à côté d'elle : servir `maquettes/pile/` avec le modèle
copié en `model.json` (c'est ainsi qu'elle tient dans un artefact de claude.ai).

Son juge, `tests/pile.js`, vérifie qu'un parcours au hasard est défait en remontant le temps et
se rejoue au même endroit, que sortir d'une fonction (Échap, la croix, ou la lecture automatique
après le dernier appel) ramène l'appelante sur la ligne de l'appel, marqué parcouru, que ↑ ↓
parcourent les lignes montrées, sans les lignes de commentaire en bulles, sans changer le parcours
ni le temps, que ← → vont d'appel en appel dans l'ordre du texte, sur une même ligne aussi, et ne
bougent pas au-delà du premier et du dernier, qu'Entrée entre dans l'appel de la ligne et ne fait
rien sur une ligne sans appel, qu'Échap ferme d'abord le choix d'une méthode, que ⌘Z (Ctrl+Z) et
⌘⇧Z (Ctrl+Maj+Z) défont et refont, que cinq cartes au plus sont
montrées et les autres comptées, qu'aucun commentaire n'est perdu quand on les met à part (chaque
ligne de commentaire de chaque corps va avec une ligne de code, chaque ligne qui en a est marquée,
la bulle du curseur paraît quand sa ligne en a, et B redonne toutes les lignes), qu'à
chaque pas, sur ce qui est dessiné, il y a une carte par fonction en cours et aucune autre, que
chaque carte est posée sur celle qui l'appelle (décalée de 16 px et 34 px) ou commence la pile
suivante, que la carte courante est sur le dessus de la dernière pile, que chaque pile montre
ses cinq dernières cartes et compte les autres, qu'il y a un fil par pile à part et pour la place
vide, que déplacer des cartes ne change jamais le parcours (bandes glissées au hasard, piles
remises sur leur carte, R), qu'une carte sortie du milieu d'une pile emmène celles posées sur
elle, qu'un appel fait depuis une carte à part se pose sur elle, qu'une pile vidée laisse sa
place, où s'ouvre l'appel suivant de sa carte, que remonter le temps retrouve les piles, qu'une
pile lâchée sur la bande de sa carte s'y remet, qu'une pile à part se déplace entière par sa
première carte, que la croix d'une place la retire, que R refait une seule pile, qu'un clic sur
la bande d'une carte du dessous y ramène toujours, et qu'une longue lecture automatique ne lève pas d'erreur.

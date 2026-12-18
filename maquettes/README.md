# Les maquettes

Une maquette essaie une manière de voir et de parcourir le code sur un bout du compilateur, avant
d'en faire une vue d'Ariane. Chacune lit le même modèle du code (`ariane-model/2`, écrit par
`extract/codemodel.py` ; `ariane-model/1`, sans les données, se lit encore), souvent restreint à
une tranche par `--entry`, et en fait une page autonome par `--page`.

| Maquette | Ce qu'elle essaie |
| :--- | :--- |
| [`pile/`](pile/) | la table à cartes : un parcours simulé, pas à pas, comme dans un débogueur, avec la vue d'ensemble que le débogueur n'a pas, plusieurs chemins ouverts à la fois, et les données en cartes elles aussi |

## La table à cartes

Le programme est un graphe ; la maquette est une table à cartes, comme celle d'un bateau, pour le
lire et le parcourir. Une carte est une fonction, avec toutes ses lignes, ouverte depuis un appel
d'une autre carte : les cartes ouvertes forment un arbre, et chaque pile de cartes est un chemin
dans le graphe, de l'entrée à une carte. Plusieurs chemins peuvent être ouverts à la fois. Une
carte est au front : celle où l'on est. Quand on ouvre un appel depuis le front, la carte de
l'appelée se pose sur lui, comme une page imprimée sur une autre, un peu décalée vers la droite et
vers le bas ; elle arrive par la droite, comme apportée à la main : soulevée, elle glisse au-dessus
de la pile, ralentit et se pose (0,65 s). Une carte fermée repart de même vers la droite. La carte
d'où on l'a ouverte reste entière dessous, telle qu'on l'a laissée. La bande du haut de chaque
carte reste visible : la fonction, la ligne où elle s'est arrêtée, sa progression ; la barre de
chaque carte dit ce qui lui reste à faire. Une carte du dessous remonte entière tant que le
pointeur reste sur sa bande du haut ; un clic sur une carte l'amène au front, sans rien fermer.

**Le fil d'Ariane** est porté par les cartes elles-mêmes : la carte au front a un liseré vert franc,
celle d'où on l'a ouverte un liseré plus clair, et ainsi de suite jusqu'à l'entrée, de plus en plus
clair et fin ; les cartes des autres chemins n'en ont pas. Rien n'est dessiné entre les cartes : où
qu'elles soient sur la table, le liseré dit le chemin du front.

**Lire et avancer.** Le curseur de la carte au front est une ligne, surlignée en jaune, et l'appel
qui est sur cette ligne (le premier de la ligne, ou celui où en est la fonction s'il y est). ↑ et ↓
le mènent d'une ligne montrée à la suivante (en bulles, les lignes de commentaire sont sautées) :
c'est une manière de lire, pas un pas du parcours ; le temps ne bouge pas, et le curseur revient
sur l'appel en cours au prochain mouvement dans le temps. ← et → vont à l'appel précédent ou
suivant à partir de la ligne du curseur, et d'un appel au suivant sur une ligne qui en a
plusieurs : c'est un pas, gardé dans le temps. Au premier et au dernier appel, la carte tressaille
et rien ne bouge. Entrée entre dans l'appel de la ligne ; sur une ligne sans appel, rien. ⌘Z
(Ctrl+Z) remonte le temps d'un mouvement, ⌘⇧Z (Ctrl+Maj+Z) le rejoue.

**Tout ce qui concerne une carte est sur la carte.** Son pourquoi est un post-it collé en haut
(voir plus bas). Un second post-it, dynamique, suit le curseur de la carte au front : accroché à la
ligne lue, à droite de la carte (sous la ligne quand elle va trop loin), il dit l'appel de cette
ligne : la fonction où il mène et comment elle a été trouvée, la première phrase de son pourquoi
(ou « pourquoi manquant »), son nombre de pas, une récursion, les conditions qui le gardent dans le
texte (non évaluées) ; pour un appel virtuel, les méthodes possibles, qu'un clic choisit ; « déjà
parcouru » ou « dernier appel » quand c'est le cas. En bulles, il porte aussi les commentaires de la
ligne. Sur une ligne sans appel ni commentaire, il n'y en a pas. Ce qui ne concerne aucune carte
est dans l'en-tête (le nombre de piles et de cartes, l'état de la lecture automatique et sa
profondeur) ou dans la bande du parcours (l'état du temps où l'on est).

Fermer la carte au front, par Échap ou par sa croix, ferme aussi les cartes ouvertes depuis elle,
et ramène dans la carte d'où on l'a ouverte, telle qu'on l'a laissée, sur la ligne de l'appel,
comme un débogueur qui finit une fonction : l'appel y est marqué « ✓ parcouru », → passe à l'appel
suivant et Entrée y entre de nouveau. La croix d'une autre carte, quand elle est sur le dessus de
sa pile, la ferme avec les cartes ouvertes depuis elle ; si le front en était, il revient de même à
la carte d'où elle avait été ouverte. Il n'y a pas d'état « fin de fonction » ; une fonction sans
appel n'a que des lignes à parcourir. La lecture automatique part du front, sort d'une fonction
après son dernier appel, et n'entre pas de nouveau dans un appel parcouru.

**Les données aussi sont des cartes.** Dans une carte de fonction, les noms des champs, des
variables globales (`gGlobal`) et des classes du modèle sont des liens violets ; un champ affecté
sur la ligne (à gauche d'un `=` ou d'une affectation composée, sous `++` ou `--`) est souligné
d'un trait plein. Le post-it de la ligne lue les énumère : le nom, ce que c'est (champ de telle
classe, variable globale, classe), son type tel qu'il est écrit, écrit ou lu ici. Un clic sur l'un
d'eux, ou Maj+Entrée (avec un choix de 1 à 9 quand la ligne en nomme plusieurs), ouvre la carte de
sa classe, posée sur la carte d'où on l'ouvre, dans le même arbre : un champ ouvre sa classe, une
variable globale la classe de son type (`gGlobal` ouvre `global`), une classe elle-même. Une carte
de données porte la marque « données » ; ses lignes sont la déclaration de la classe (754 lignes
pour `global`), son curseur est sur un champ : celui qu'on a nommé, ou le premier. ↑ ↓ vont de
ligne en ligne, ← → de champ en champ, Entrée ouvre la classe du type du champ quand le modèle
l'a. Le post-it de la ligne lue dit le champ : son type, la classe de ce type, les fonctions de la
tranche qui l'écrivent et celles qui le lisent (le nomment sans l'affecter) ; un clic sur l'une
ouvre sa carte, posée sur la carte de données, lue à la première ligne où elle l'écrit, ou le lit.
Échap ramène sur le champ, puis, depuis la carte de données, sur la ligne de la fonction qui la
nommait, l'appel du curseur intact. La lecture automatique n'entre jamais dans une donnée, et
s'arrête sur une carte de données. Écrit et lu sont des faits du texte, pas de l'exécution :
un champ passé par référence ou modifié par une de ses méthodes est compté comme lu.

**La table : plusieurs chemins, plusieurs piles.** L'état du parcours est un arbre de cartes et un
front, et il change dans le temps :

- chaque carte ouverte a un parent, la carte d'où on l'a ouverte, et l'appel qui l'a ouverte ;
  l'entrée n'en a pas ;
- le front est la carte où l'on est ; son chemin, de l'entrée au front, est la pile des appels
  d'un débogueur.

La disposition est tenue à part, hors du temps : des piles, chacune avec sa position et ses cartes
dans l'ordre où elles y ont été posées, la dernière dessus.

| Geste | Arbre et front | Disposition |
| :--- | :--- | :--- |
| Entrée, depuis le front a | on ouvre c depuis a, et c devient le front ; si la carte de cet appel est déjà ouverte depuis a, sur un autre chemin, c'est elle qui revient au front | c se pose sur a, dans la pile de a |
| Maj+Entrée, ou un clic sur une donnée, depuis le front a | on ouvre depuis a la carte d de sa classe, et d devient le front ; de même, depuis une carte de données, une fonction qui écrit ou lit le champ | d se pose sur a |
| clic sur une carte b | b devient le front ; rien n'est fermé | b passe sur le dessus de sa pile, et sa pile devant les autres |
| Échap, ou la croix du front c | c est fermée, avec les cartes ouvertes depuis elle ; le front revient à son parent, sur la ligne de l'appel, l'appel parcouru (sur le champ, dans une carte de données ; sur la ligne de la référence, pour une carte de données) | les cartes fermées quittent la table |
| la croix d'une autre carte | elle est fermée, avec les cartes ouvertes depuis elle | de même |
| glisser la bande d'une carte | rien | la carte seule quitte sa pile pour une pile à elle ; les cartes posées sur elle restent et se resserrent |
| Maj + glisser, ou glisser une carte seule dans sa pile | rien | toute la pile se déplace |
| lâcher sur la bande de la carte du dessus d'une autre pile | rien | la carte, ou la pile, se pose dessus (sous le front, s'il est dans cette pile) |
| appuyer sur une carte | rien | sa pile passe devant les autres piles, et devant le parcours |
| appuyer sur le parcours | rien | il passe devant les piles, et y reste quand le front change, jusqu'à ce qu'on appuie sur une carte |
| glisser la bande du parcours | rien | il quitte sa place sous la première pile pour l'endroit où on le lâche ; son bord droit l'élargit ou le rétrécit |
| R, « ranger » dans l'en-tête | rien | une seule pile, à sa place de départ : les cartes des autres chemins dessous, puis le chemin du front, le front dessus ; le parcours revient à sa place |

Il en découle que :
- il y a exactement une carte dessinée par carte ouverte, et aucune autre ;
- la carte au front est toujours sur le dessus de sa pile, et une carte ouverte depuis elle se pose
  sur elle, où qu'elle soit ;
- seules les cartes du chemin du front ont un liseré, et il s'éclaircit à chaque pas vers l'entrée ;
- déplacer des cartes ne change jamais le parcours ;
- la disposition est indexée par l'identité des cartes : remonter le temps retrouve les cartes là
  où elles étaient.

Une carte sortie de sa pile prend la moitié de la table (au moins 480 px) ; une pile de toute la
largeur qu'elle quitte prend la même, et les deux piles tiennent côte à côte, cinq cartes montrées
dans chacune, sans se couvrir. R rend à la pile unique toute la largeur. La carte du dessus d'une pile à part se redimensionne par son coin, et toute la pile prend sa
taille. Chaque pile montre ses cinq dernières cartes et compte les autres. La pile du front passe
devant les autres quand le front change ; une pile qu'on glisse aussi. La disposition est gardée au
rechargement.

**Les commentaires à part.** Le pourquoi d'une fonction, le commentaire qui va avec elle, est un
post-it collé en haut de sa carte, toujours visible (rose quand il manque). Par défaut, une carte montre le code seul : les lignes qui ne sont que
commentaire et les commentaires de fin de ligne sont ôtés, et les lignes vides qu'ils laissent se
réduisent à une. Les numéros restent ceux du fichier : un saut dit qu'un commentaire a été ôté. Un
bloc de lignes de commentaire va avec la ligne de code qui le suit (ce dont il parle), un
commentaire de fin de ligne avec sa ligne ; une ligne qui a des commentaires est marquée ❝ dans la
marge. La bulle de la ligne du curseur s'affiche d'elle-même, à droite de la carte, reliée à la
ligne par des pointillés (sous la ligne quand celle-ci est trop longue), dans le post-it de la ligne
lue ; le pointeur sur une autre ligne qui a des commentaires montre les siens, et le post-it de la
ligne lue revient quand il la quitte. Une ligne qui continue une instruction montre les commentaires du début de
l'instruction. Dans la bulle, les lignes qui se suivent sont rejointes en paragraphes, et une ligne
qui se lit comme du code (finie par `;`, `{` ou `}`) est gardée telle quelle. La touche B (ou le
bouton de l'en-tête) remet les commentaires dans le code, pour comparer.

Dans une pile, seules les cinq dernières cartes sont montrées. Les autres restent sous la cinquième,
dont le bord dessine leur tranche (un trait par carte, trois au plus) et dont la bande dit leur
nombre, « + 3 cartes dessous » ; le pointeur sur ce nombre donne leurs noms. En bas, le parcours
dessine tout le chemin déjà fait, dans le temps, comme un graphe de flammes : un clic y ramène.
Le parcours est une fenêtre de la table, comme une carte : appuyer dessus le met devant les piles,
et sa bande le déplace (voir la table des gestes plus haut).

Le parcours suit le texte, pas une exécution. Un pas est un appel à une fonction du modèle, dans
l'ordre du texte ; les conditions qui le gardent sont montrées, pas évaluées. Un appel virtuel
sur l'objet lui-même est résolu comme le fait le C++, par la classe de l'objet, quand le parcours
la connaît : la classe de la méthode choisie pour un appel virtuel, ou celle d'un constructeur.
Sinon le lecteur choisit la méthode ; la maquette ne devine rien. Le parcours exécuté viendra de
l'instrumentation (étape 3 du plan) et pourra se rejouer sur la même table.

| Geste | Clavier | Manette |
| :--- | :--- | :--- |
| ligne précédente, ligne suivante (le temps ne bouge pas) | ↑ ↓ | croix en haut, en bas |
| appel précédent, appel suivant (au premier et au dernier, rien ne bouge) | ← → | croix à gauche, à droite |
| entrer dans l'appel de la ligne | Entrée | bouton A |
| ouvrir une donnée de la ligne (champ, variable globale, classe) | Maj+Entrée, ou un clic sur son nom | gâchette droite |
| dans une carte de données : champ précédent, suivant ; la classe du type du champ | ← → ; Entrée | croix ; bouton A |
| fermer la carte au front, avec les cartes ouvertes depuis elle : retour sur la ligne de l'appel | Échap, ou la croix × de la carte | bouton B |
| revenir d'un mouvement dans le temps, le rejouer | ⌘Z et ⌘⇧Z (Ctrl+Z et Ctrl+Maj+Z) | boutons X et Y |
| lecture automatique | Espace | Start |
| profondeur de la lecture automatique | + et − | LB et RB |
| choisir la méthode d'un appel virtuel, ou la donnée d'une ligne | 1 à 9, ou ↑ ↓ et Entrée ; Échap y renonce | croix en haut, en bas, et A ; B y renonce |
| commentaires en bulles ou dans le code | B | — |
| amener une carte au front | un clic sur la carte | — |
| mettre une pile, ou le parcours, au premier plan | appuyer dessus | — |
| déplacer le parcours | glisser sa bande | — |
| déplacer une carte seule, ou toute sa pile ; la poser sur une autre pile | glisser une bande, Maj + glisser (voir la table plus haut) | — |
| une seule pile, le parcours à sa place | R, « ranger » dans l'en-tête | — |

Un clic sur un nom souligné entre dans cet appel, ou ouvre cette donnée ; dans une autre carte que
le front, celle-ci passe d'abord au front.

Construire la maquette sur le compilateur ocpp (l'index vient de `extract/codeindex.py`) :

```bash
python3 extract/codemodel.py --index index.json --root FAUST --entry compileOCPP --page maquettes/pile/index.html --out ocpp.json --html pile-ocpp.html
```

La maquette peut aussi lire son modèle à côté d'elle : servir `maquettes/pile/` avec le modèle
copié en `model.json` (c'est ainsi qu'elle tient dans un artefact de claude.ai).

Son juge, `tests/pile.js`, fait un parcours au hasard (entrer, avancer, fermer le front par Échap,
par sa croix ou après le dernier appel, amener une carte au front d'un clic, fermer une autre carte
par sa croix, glisser des cartes et des piles, les poser sur une autre pile, R) et vérifie :

- que le parcours est défait en remontant le temps et se rejoue au même endroit ;
- que le post-it de la ligne lue dit l'appel de la ligne, ou rien sur une ligne sans appel, et
  les méthodes d'un appel virtuel, avec les commentaires en bulles comme dans le code ;
- que fermer le front ferme les cartes ouvertes depuis lui et ramène son parent sur la ligne de
  l'appel, marqué parcouru ; qu'un clic amène la carte au front sans rien fermer ; qu'Entrée ouvre
  une carte depuis le front sans fermer les autres chemins, ou ramène la carte de cet appel si elle
  est déjà ouverte ; que la croix d'une autre carte la ferme avec les cartes ouvertes depuis elle ;
- qu'à chaque pas, sur ce qui est dessiné, il y a une carte par carte ouverte et aucune autre, que
  chaque carte est dans une pile et une seule, posée sur celle du dessous (décalée de 16 px et
  34 px) et au-dessus d'elle, que chaque pile montre ses cinq dernières cartes et compte les autres,
  que le front est sur le dessus de sa pile, que seul le chemin du front a un liseré vert, plus
  clair à chaque pas vers l'entrée, et que rien n'est dessiné entre les cartes ;
- que déplacer des cartes ne change jamais le parcours, qu'une carte glissée part seule (les
  autres restent dans leur pile, dans leur ordre), avec Maj toute sa pile, et qu'une carte ou une
  pile lâchée sur une autre pile s'y pose (sous le front, s'il y est) ;
- avec un modèle `ariane-model/2`, que chaque référence à une donnée d'un corps est dessinée là où
  les faits la mettent, son nom tel qu'il est écrit (ou sous un appel au même endroit, le
  constructeur nommé par sa classe) ; qu'une donnée ouverte depuis le front donne la carte de sa
  classe, posée sur lui, le curseur sur le champ nommé ; qu'une fonction ouverte depuis un champ
  est lue à une ligne où elle l'écrit ou le nomme ; que fermer une carte de données ramène sur la
  ligne de la référence, le curseur intact, et fermer une carte ouverte depuis un champ sur ce champ.

Un scénario fixe vérifie ensuite plusieurs chemins à la fois : une carte sortie de sa pile, amenée
au front, une carte ouverte depuis elle et posée sur elle pendant que les cartes de l'autre chemin
restent ouvertes, le liseré qui suit le front d'un chemin à l'autre, ⌘Z et ⌘⇧Z, Échap qui ferme le
front sans toucher l'autre chemin, la croix d'une carte de l'autre chemin, une pile reposée sur
l'autre, R, et Entrée sur l'appel d'une carte déjà ouverte ; puis le parcours : appuyer dessus le
met devant les piles, sa bande le déplace, sans changer l'arbre, le front ni le temps, un clic dedans
remonte le temps et le laisse devant, appuyer sur une carte remet sa pile devant lui, et R le
remet à sa place. Puis les données : la première ligne de l'entrée qui nomme un champ, son
post-it, Maj+Entrée et le choix, la carte de la classe, le post-it du champ (type, écrivains,
lecteurs, comme les faits les donnent), ← →, une fonction ouverte depuis le post-it, Échap deux
fois, Espace sur une carte de données qui ne lance rien, ⌘Z jusqu'avant les données et ⌘⇧Z. Puis
les touches : ↑ ↓ parcourent les
lignes montrées, sans les lignes de commentaire en bulles, sans changer le parcours ni le temps ;
← → vont d'appel en appel dans l'ordre du texte, sur une même ligne aussi, et ne bougent pas
au-delà du premier et du dernier ; Entrée entre dans l'appel de la ligne et ne fait rien sur une
ligne sans appel ; Échap ferme d'abord le choix d'une méthode ; ⌘Z (Ctrl+Z) et ⌘⇧Z (Ctrl+Maj+Z)
défont et refont ; la manette fait de même. Enfin, aucun commentaire n'est perdu quand on les met à
part (chaque ligne de commentaire de chaque corps va avec une ligne de code, chaque ligne qui en a
est marquée, la bulle du curseur paraît quand sa ligne en a, et B redonne toutes les lignes), et une
longue lecture automatique ne lève pas d'erreur. `WALK=60 TICKS=200 node tests/pile.js page.html`
raccourcit les deux parcours.

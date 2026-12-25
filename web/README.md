# La page d'Ariane

L'application est une page statique. Vide, elle ouvre un projet C, C++, TypeScript ou JavaScript ; un projet ouvert se lit et
se parcourt sur une table à cartes. Ce texte dit comment la page est faite, comment la servir et
l'essayer, puis ce que fait la table, geste par geste. Le reste (les projets, les liens, ce qui est
gardé, les erreurs) est dans la [spécification](../specification/L-APPLICATION-WEB.md).

| Fichier | Ce qu'il fait |
| :--- | :--- |
| `index.html`, `ariane.css` | la page : l'en-tête, la page vide, la table, les boîtes de dialogue, l'aide |
| `table.js` | la table à cartes ; elle ne connaît que le modèle qu'on lui donne |
| `notes.js` | les annotations : leurs empreintes, leurs états, ce qui est à revoir, la réunion de deux copies, où elles sont gardées |
| `since.js` | ce qui a changé depuis la version vue : quelles entités sont les mêmes, l'état de chacune, ce qui est gardé d'une version |
| `draw.js` | le tirage au sort : ce que donne une graine, ce qui compte pour un bilan, les intervalles exacts, le temps, la ligne qui rejoue un tirage |
| `app.js` | l'application : ouvrir, lire à mesure, les réglages, l'adresse, ce qui est gardé |
| `address.js` | la forme des liens, dans les deux sens |
| `github.js` | un dépôt public de GitHub : ses versions, son arbre, ses fichiers |
| `store.js` | ce que le navigateur garde (IndexedDB) : fichiers, morceaux d'index, modèles, piles |
| `project.js` | un worker par projet : pour le C++, il distribue les unités aux lecteurs et calcule les modèles ; les lecteurs sont créés par la page, qui les lui prête. Pour TypeScript et JavaScript, il lit tout lui-même |
| `language.js` | les langages lus, et celui d'un projet : le plus fréquent, ou celui des réglages |
| `settings.js` | les réglages d'un projet, et ce qu'un modèle dit de lui : pour la page et pour `reader/ready.mjs` |
| `cxx/` | le lecteur C++ et ce qui l'entoure ([`PROVENANCE.md`](cxx/PROVENANCE.md)) |
| `ts/` | le lecteur TypeScript et JavaScript : `files.js` (ce qui est lu, les paquets, les pages), `read.js` (les règles), `start.js` (les points de départ) |
| `vendor/` | l'analyseur de TypeScript et ses descriptions des bibliothèques, copiés par `reader/vendor.mjs` ([`PROVENANCE.md`](vendor/PROVENANCE.md)) |
| `projets.json` | les réglages connus de quelques projets, et les exemples de la page vide |
| `modeles/` | les modèles préparés d'avance, par `reader/ready.mjs` ; vide dans le dépôt, remplie quand le site est publié |
| `version.json` | la version de l'application et l'empreinte des règles qui font un modèle (`reader/version.mjs`), écrites quand le site est publié ; `null` dans le dépôt |

## Servir la page

Elle lit des fichiers à côté d'elle : il lui faut un serveur de fichiers, même sur sa machine.

```bash
python3 -m http.server -d web 8000
```

Puis ouvrir `http://localhost:8000/`. Le premier projet télécharge son lecteur (7,5 Mo pour le C++, 2 Mo pour
TypeScript), gardé ensuite par le navigateur.

`extract/codemodel.py --html` fait de la même page un fichier autonome qui s'ouvre sans serveur, avec
un modèle dedans : la table, sans de quoi ouvrir d'autres projets.

## La table à cartes

Dans un projet TypeScript ou JavaScript, une carte peut aussi être un module, c'est-à-dire ce qu'un fichier exécute à son
chargement, ou une page HTML, dont les pas sont les scripts. Ce qu'un module déclare y est replié sur sa première ligne, qui dit
combien de lignes sont cachées ; son nom mène à sa carte.

Le programme est un graphe ; la page est une table à cartes, comme celle d'un bateau, pour le
lire et le parcourir. Une carte est une fonction, avec toutes ses lignes, ouverte depuis un appel
d'une autre carte : les cartes ouvertes forment un arbre, et chaque pile de cartes est un chemin
dans le graphe, de l'entrée à une carte. Plusieurs chemins peuvent être ouverts à la fois. Une
carte est au front : celle où l'on est. Quand on ouvre un appel depuis le front, la carte de
l'appelée se pose sur lui, comme une page imprimée sur une autre, un peu décalée vers la droite et
vers le bas ; elle arrive par la droite, comme apportée à la main : soulevée, elle glisse au-dessus
de la pile, ralentit et se pose (0,65 s). Une carte fermée repart de même vers la droite. La carte
d'où on l'a ouverte reste entière dessous, telle qu'on l'a laissée. La bande du haut de chaque
carte reste visible : le nom de la fonction, le fichier où est son texte (au survol, ses lignes),
la ligne où elle s'est arrêtée, sa progression ; la barre de chaque carte dit ce qui lui reste à
faire. Une carte est large de 120 colonnes de code, plus ses numéros de ligne, ou de sa pile quand
celle-ci est plus étroite : elle ne prend pas toute la table quand ses lignes n'en ont pas besoin.
Cette largeur se mesure dès que la page est disposée : une page chargée cachée (le cadre d'un
artefact peut l'être) la mesure quand elle paraît, au lieu de donner aux cartes toute la table. Une
carte du dessous remonte entière tant que le
pointeur reste sur sa bande du haut ; un clic sur une carte l'amène au front, sans rien fermer.

**Le fil d'Ariane** est porté par les cartes elles-mêmes : la carte au front a un liseré vert franc,
celle d'où on l'a ouverte un liseré plus clair, et ainsi de suite jusqu'à l'entrée, de plus en plus
clair et fin ; les cartes des autres chemins n'en ont pas. Rien n'est dessiné entre les cartes : où
qu'elles soient sur la table, le liseré dit le chemin du front.

**Lire et avancer.** Le curseur de la carte au front est une ligne, surlignée en jaune, et un lien
marqué sur cette ligne : le nom où ← → se sont arrêtées, sinon l'appel de la ligne (celui où en est
la fonction s'il y est, ou le premier). ↑ et ↓ le mènent d'une ligne montrée à la suivante (en
bulles, les lignes de commentaire sont sautées) : c'est une manière de lire, pas un pas du
parcours ; le temps ne bouge pas, et le curseur revient sur l'appel en cours au prochain mouvement
dans le temps.

← et → vont au lien précédent ou suivant, dans l'ordre du texte, à partir du lien marqué, ou de la
ligne quand elle n'en a pas. Les liens où elles s'arrêtent sont les appels et tous les noms qui
mènent à une autre ligne que la leur : champs, classes, typedefs, énumérations et leurs constantes,
fonctions nommées sans être appelées, méthodes déclarées sans corps, macros, variables globales. Les
variables locales et les paramètres n'en sont pas : ils sont plus nombreux que tous les autres
ensemble, et ne mènent qu'à une ligne du même texte ; un clic ou Maj+Entrée y va. La règle est la
même dans toutes les cartes, celles des déclarations comprises. S'arrêter sur un nom est une
lecture, comme ↑ ↓ : le temps ne bouge pas. S'arrêter sur un appel (dans une carte de classe, sur un
champ déclaré) est un pas, gardé dans le temps. Maj+← et Maj+→ vont d'appel en appel, ou de champ en
champ dans une carte de classe, sans s'arrêter aux noms. Au premier et au dernier lien, la carte
tressaille et rien ne bouge.

Entrée suit le lien marqué : elle entre dans l'appel, ou ouvre la définition du nom ; sans lien
marqué, rien. Fermer une carte ouverte par un nom ramène sur ce nom, marqué, et ← → repartent de là.
⌘Z (Ctrl+Z) remonte le temps d'un mouvement, ⌘⇧Z (Ctrl+Maj+Z) le rejoue.

**Tout ce qui concerne une carte est sur la carte.** Son commentaire est un post-it collé en haut,
son texte seul ; sans commentaire, pas de post-it (voir plus bas). Il n'y a pas de post-it de la
ligne lue : ce que désigne un nom de la ligne est dit au survol de son lien, et Maj+Entrée offre
les liens de la ligne ; en bulles, la bulle de la ligne lue porte ses commentaires, et rien
d'autre. Ce qui ne concerne aucune carte est dans l'en-tête (le nombre de piles et de cartes,
l'état de la lecture automatique et sa profondeur) ou dans la bande du parcours (l'état du temps
où l'on est).

Fermer la carte au front, par Échap ou par sa croix, ferme aussi les cartes ouvertes depuis elle,
et ramène dans la carte d'où on l'a ouverte, telle qu'on l'a laissée, sur la ligne de l'appel,
comme un débogueur qui finit une fonction : l'appel y est marqué « ✓ parcouru », → passe à l'appel
suivant et Entrée y entre de nouveau. La croix d'une autre carte, quand elle est sur le dessus de
sa pile, la ferme avec les cartes ouvertes depuis elle ; si le front en était, il revient de même à
la carte d'où elle avait été ouverte. Il n'y a pas d'état « fin de fonction » ; une fonction sans
appel n'a que des lignes à parcourir. La lecture automatique part du front, sort d'une fonction
après son dernier appel, et n'entre pas de nouveau dans un appel parcouru.

**D'une carte à sa voisine.** Les voisines d'une carte sont celles que sa carte appelante ouvre par
un lien de même sorte, dans l'ordre du texte. La carte au front les nomme dans deux flèches : ↑ en
haut, la précédente ; ↓ en bas, la suivante (au bas de la fenêtre tant que celui de la carte est plus
bas). Un clic sur la flèche, ou Maj+↑ et Maj+↓, y va sans
repasser par la carte appelante : la voisine prend la place de la carte au front, qui est fermée avec
les cartes ouvertes depuis elle, et le curseur de la carte appelante va sur l'appel de la voisine.
C'est un seul mouvement dans le temps : ⌘Z le défait. Ce qu'est la voisine suivante dépend de ce qui a
ouvert la carte :

- un appel : l'appel suivant, comme Maj+→ dans la carte appelante ;
- un nom : le nom suivant qui ouvre une carte, sans s'arrêter aux appels ni aux locales ;
- dans une carte de classe, le type d'un champ : le champ suivant dont le type a sa carte ;
- un champ, pour une fonction qui l'écrit ou le lit : la fonction suivante de la liste de ce champ.

Aller à la suivante puis à la précédente ramène donc à la même carte ; seule exception, une carte
ouverte par un nom où ← → ne s'arrêtent pas (une locale, ou, par la recherche, un nom écrit sous un
appel), dont les voisines sont celles des noms qui l'entourent. Un même texte appelé deux fois de
suite donne deux voisines : la ligne diffère, et parfois la condition. La flèche dit la ligne de
l'appel, ce qu'il ouvre et la condition du texte qui le garde, non évaluée : deux appels voisins dans le
texte peuvent s'exclure à l'exécution. Quand la voisine est un appel virtuel dont la classe n'est pas
connue, la flèche dit le nombre de méthodes et offre le même choix qu'Entrée ; y renoncer ne change
rien. À la première et à la dernière voisine, la flèche manque, et la touche fait tressaillir la carte.
L'entrée n'a pas de voisine, ni une classe ouverte par la recherche depuis une de ses méthodes. La carte
quittée glisse vers le haut quand on va à la suivante, vers le bas quand on va à la précédente, et
découvre sa voisine, déjà à sa place.

**Tout nom mène à sa définition** (la règle Lien de la spécification). Dans une carte, chaque nom
que clang résout vers une entité du projet est un lien, dans la couleur de sa sorte : violet pour
un champ, une variable globale, une classe, un typedef, une énumération, une méthode déclarée sans
corps ; bleu en tirets pour une fonction ; vert d'eau pour une constante et une macro ; une locale
ou un paramètre sans couleur, souligné au survol. Un nom affecté sur la ligne (à gauche d'un `=` ou
d'une affectation composée, sous `++` ou `--`) est souligné d'un trait plein. Le survol d'un lien
dit ce que le nom désigne. Le nom d'une fonction à un pas du parcours est l'appel : il y entre,
comme Entrée. Un autre nom, d'un clic ou par Maj+Entrée (les liens de la ligne lue : ses appels et
ses noms, un par destination, avec un choix de 1 à 9 quand il y en a plusieurs), ouvre la carte de
sa définition, posée sur la carte d'où on l'ouvre, dans le même arbre, lue à la ligne de la
définition : le corps d'une fonction (même hors de la tranche ou de l'infrastructure, ce que dit sa
bande), la déclaration d'une classe (pour un champ, le curseur sur ce champ ; pour une méthode
déclarée sans corps, à sa ligne), d'une énumération (pour une de ses constantes), d'un typedef,
d'une variable globale, d'une macro. Une locale ou un paramètre, ou un nom à sa propre définition,
mène dans la carte elle-même : la lecture va à la ligne de sa déclaration, sans mouvement dans le
temps.

**Ce qui n'est pas compilé.** Une branche de `#if` que la compilation n'a pas gardée est grise, sans lien, et sa première
ligne dit « non compilé », avec les directives qui y mènent quand c'est un `#elif` ou un `#else`. Quand la condition teste
une option du projet, un bouton à côté ouvre les réglages sur cette option.

**Chercher un nom.** `/` (ou « chercher un nom » dans l'en-tête) ouvre la recherche. On tape une
partie du nom, sans souci des majuscules ; plusieurs mots doivent tous y être. Elle trouve tout nom
que le modèle définit, sauf les locales et les paramètres : fonctions, classes, champs, méthodes
déclarées sans corps, typedefs, énumérations et leurs constantes, variables globales, macros. Elle ne
cherche ni dans le code ni dans les commentaires. Viennent d'abord les noms qui sont ce qu'on a tapé,
puis ceux qui commencent par lui, puis ceux qui le contiennent ; à égalité, les fonctions du parcours,
de la plus proche de l'entrée à la plus lointaine. Chaque nom dit sa sorte, son fichier, sa ligne, et
le nombre de cartes de son chemin ; le chemin du nom choisi est écrit sous la liste. ↑ ↓ choisissent,
Entrée ou un clic ouvre, Échap ou un clic ailleurs ferme, sans rien changer.

Ouvrir un nom ouvre toutes les cartes du plus court chemin depuis l'entrée, posées l'une sur l'autre,
la sienne au front, comme si l'on était entré dans chaque appel l'un après l'autre : une carte déjà
ouverte sur ce chemin est reprise, les autres chemins restent ouverts. C'est un seul mouvement dans le
temps : ⌘Z le défait d'un coup. Le chemin suit les appels, avec la règle d'Entrée pour les appels
virtuels : la classe de l'objet quand elle est connue, sinon la méthode qui mène au nom, et sa carte
dit « méthode choisie par la recherche ». Si, sur tous les chemins, la classe connue exécute une autre
méthode, la carte s'ouvre depuis l'appel le plus proche et le dit. Ce qu'aucun pas n'atteint (une
déclaration, une fonction hors de la tranche) s'ouvre depuis la carte la plus proche de l'entrée qui
le nomme ou l'appelle ; une classe que rien ne nomme, depuis la carte d'une de ses méthodes. Tout nom
que la recherche trouve a donc un chemin.

Une carte de déclaration dit sa sorte dans sa bande (classe, typedef, énumération, variable
globale, macro) ; ses lignes sont la déclaration (754 lignes pour la classe `global`). Dans une
carte de classe, le curseur est sur un champ : celui qu'on a nommé, ou le premier ; ↑ ↓ vont de
ligne en ligne, ← → de lien en lien, Maj+← → de champ en champ, Entrée ouvre la classe du type du
champ quand le modèle l'a, ou la définition du nom marqué.
Sur un champ, Maj+Entrée offre, après les liens de sa ligne, les fonctions de la tranche qui
l'écrivent, puis celles qui le lisent (le nomment sans l'affecter) ; l'une choisie, sa carte se pose
sur la carte de la classe, lue à la première ligne où elle l'écrit, ou le lit. Échap ramène sur le
champ, puis, depuis la carte de déclaration, sur la ligne du nom, l'appel du curseur intact. La
lecture automatique n'entre jamais dans une déclaration, et s'arrête sur une carte de
déclaration. Écrit et lu sont des faits du texte, pas de l'exécution : un champ passé par
référence ou modifié par une de ses méthodes est compté comme lu.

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
| Entrée sur un appel, depuis le front a | on ouvre c depuis a, et c devient le front ; si la carte de cet appel est déjà ouverte depuis a, sur un autre chemin, c'est elle qui revient au front | c se pose sur a, dans la pile de a |
| Entrée sur un nom, Maj+Entrée, ou un clic sur un nom, depuis le front a | on ouvre depuis a la carte d de sa définition, et d devient le front (une locale : la lecture va à sa ligne, dans a) ; de même, depuis une carte de classe, une fonction qui écrit ou lit le champ | d se pose sur a |
| Entrée sur un nom trouvé par la recherche | on ouvre depuis l'entrée les cartes de son plus court chemin qui ne le sont pas, en un seul mouvement ; la dernière devient le front | chacune se pose sur celle d'où on l'ouvre |
| clic sur une carte b | b devient le front ; rien n'est fermé | b passe sur le dessus de sa pile, et sa pile devant les autres |
| Échap, ou la croix du front c | c est fermée, avec les cartes ouvertes depuis elle ; le front revient à son parent, sur la ligne de l'appel, l'appel parcouru (sur le champ, dans une carte de classe ; sur le nom, pour une carte ouverte par un nom) | les cartes fermées quittent la table |
| Maj+↑ ou Maj+↓, ou un clic sur une flèche du front c | c est fermée, avec les cartes ouvertes depuis elle ; sa voisine v est ouverte depuis le même parent, le curseur du parent sur son appel, et v devient le front ; si v est déjà ouverte de là, sur un autre chemin, c'est elle qui revient au front | v prend la place de c, dans la pile de c, même quand c en a été sortie ; déjà ouverte, elle reste où elle est |
| la croix d'une autre carte | elle est fermée, avec les cartes ouvertes depuis elle | de même |
| glisser la bande d'une carte | rien | la carte seule quitte sa pile pour une pile à elle, de sa largeur ; les cartes posées sur elle restent et se resserrent |
| Maj + glisser, ou glisser une carte seule dans sa pile | rien | toute la pile se déplace |
| lâcher une carte sortie de sa pile sur la bande du dessus de cette pile | rien | elle y reprend sa place, avec les cartes posées sur elle depuis ; tant que le pointeur est sur cette bande, elle change de couleur et « remettre ici » s'affiche à côté de lui |
| lâcher ailleurs, sur une autre pile comprise | rien | la carte, ou la pile, reste où on la lâche ; aucune bande ne change de couleur |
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
- une pile ne se compose pas à la main : une carte n'y entre que si on l'ouvre depuis une carte de
  cette pile, si elle y prend la place d'une voisine, si on l'y remet, ou par R ;
- la disposition est indexée par l'identité des cartes : remonter le temps retrouve les cartes là
  où elles étaient.

Une carte sortie de sa pile garde sa largeur, et la pile qu'elle quitte garde la sienne : 120
colonnes de code, ou la table si elle est plus étroite. Sur une table trop étroite pour deux piles
côte à côte, elles se couvrent en partie, celle qu'on vient de glisser dessus. Une pile garde la place
des cartes qui en sont sorties : une carte remise revient entre les mêmes cartes, quel que soit
l'ordre des sorties et des retours (le front reste sur le dessus), et prend la taille de la pile si
celle-ci a été redimensionnée. Une pile née d'une carte sortie se remet de même, entière. Si la pile
d'où elle vient n'est plus sur la table, parce qu'elle a été remise dans une autre ou que ses cartes
sont fermées, c'est celle d'où venait cette pile. R rend la pile unique, de 120 colonnes, et oublie
les places. La carte du dessus d'une pile à part se redimensionne par son coin, et
toute la pile prend sa taille. Chaque pile montre ses cinq dernières cartes et compte les autres. La pile du front passe
devant les autres quand le front change ; une pile qu'on glisse aussi. La disposition est gardée au
rechargement.

**Les commentaires à part.** Le commentaire qui va avec une fonction ou une déclaration est un
post-it collé en haut de sa carte, toujours visible : son texte seul ; sans commentaire, pas de
post-it. Quand plusieurs blocs de commentaire se suivent au-dessus de la déclaration, c'est le dernier
qui a du texte, celui qui la touche. Quand la fonction est aussi déclarée ailleurs (un prototype,
dans un en-tête) avec un autre commentaire, le post-it montre les deux : celui de la définition
affichée, puis l'autre, sous le nom de son fichier et sa ligne. Il n'en montre qu'un quand l'un
contient tous les mots de l'autre, dans le même ordre, ou quand l'autre n'est qu'un titre de moins de
trois mots. Par défaut, une carte montre le code seul : les lignes qui ne sont que
commentaire et les commentaires de fin de ligne sont ôtés, et les lignes vides qu'ils laissent se
réduisent à une. Les numéros restent ceux du fichier : un saut dit qu'un commentaire a été ôté. Un
bloc de lignes de commentaire va avec la ligne de code qui le suit (ce dont il parle), un
commentaire de fin de ligne avec sa ligne ; une ligne qui a des commentaires est marquée ❝ dans la
marge. La bulle de la ligne du curseur s'affiche d'elle-même, à droite de la carte, reliée à la
ligne par des pointillés (sous la ligne quand celle-ci est trop longue) ; le pointeur sur une autre
ligne qui a des commentaires montre les siens, et la bulle de la ligne lue revient quand il la
quitte. Une ligne qui continue une instruction montre les commentaires du début de
l'instruction. La touche B (ou le bouton de l'en-tête) remet les commentaires dans le code, pour
comparer.

**La mise en page d'un commentaire** est la même dans le post-it et dans la bulle. Ses lignes ont été
coupées à la largeur du source ; elles sont recollées et se coupent à celle du post-it. Une coupure
voulue est gardée : une ligne vide (un nouveau paragraphe), un élément de liste, une étiquette
(`@param`, `\return`), et une ligne laissée courte, où le premier mot de la suivante tenait largement
(sous les quatre cinquièmes de la plus longue ligne de prose du commentaire), sauf au milieu d'une
phrase. Une ligne qui ne se recolle pas
sans perdre son sens est gardée telle quelle, en caractères du code : alignée par des espaces, en
retrait, ou qui se lit comme du code. Aucun mot n'est ajouté, ôté ni déplacé.

Le post-it prend la largeur de la carte, jusqu'à une longueur de ligne lisible. Un commentaire de sept
lignes au plus est montré en entier. Un plus long montre ses cinq premières, la dernière estompée, et
« tout le commentaire » le déplie, jusqu'à la moitié de la carte ; « réduire » le replie. Une carte
dépliée le reste tant qu'elle est ouverte.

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
Sinon le lecteur choisit la méthode ; la page ne devine rien. Le parcours exécuté viendra de
l'instrumentation (étape 3 du plan) et pourra se rejouer sur la même table.

| Geste | Clavier | Manette |
| :--- | :--- | :--- |
| ligne précédente, ligne suivante (le temps ne bouge pas) | ↑ ↓ | croix en haut, en bas |
| lien précédent, lien suivant : appels et noms, sauf les locales (au premier et au dernier, rien ne bouge) | ← → | croix à gauche, à droite |
| appel précédent, appel suivant | Maj+← Maj+→ | gâchette gauche tenue, et croix à gauche, à droite |
| suivre le lien marqué : entrer dans l'appel, ouvrir la définition du nom | Entrée | bouton A |
| la carte voisine, à la place de la carte au front : la précédente, la suivante | Maj+↑ Maj+↓, ou un clic sur la flèche ↑ ou ↓ de la carte | gâchette gauche tenue, et croix en haut, en bas |
| les liens de la ligne : un nom mène à sa définition (sur un champ, aussi ses écrivains et ses lecteurs) | Maj+Entrée, ou un clic sur le nom | gâchette droite |
| dans une carte de classe : champ précédent, suivant ; la classe du type du champ | Maj+← Maj+→ ; Entrée | gâchette gauche tenue, et croix ; bouton A |
| fermer la carte au front, avec les cartes ouvertes depuis elle : retour sur la ligne de l'appel | Échap ou Retour arrière, ou la croix × de la carte | bouton B |
| revenir d'un mouvement dans le temps, le rejouer | ⌘Z et ⌘⇧Z (Ctrl+Z et Ctrl+Maj+Z) | boutons X et Y |
| lecture automatique | Espace | Start |
| profondeur de la lecture automatique | + et − | LB et RB |
| choisir la méthode d'un appel virtuel, ou un lien de la ligne | 1 à 9, ou ↑ ↓ et Entrée ; Échap y renonce | croix en haut, en bas, et A ; B y renonce |
| chercher un nom, et ouvrir le chemin qui y mène | / ; ↑ ↓ et Entrée ; Échap y renonce | — |
| commentaires en bulles ou dans le code | B | — |
| annoter la carte au front ; avec une note | C puis 1 à 5 ; C, le texte, Entrée, puis 1 à 5 | — |
| choisir des lignes, et les annoter | V, ↑ ↓, puis C ; ou un clic sur un numéro, ou glisser sur les numéros ; Échap y renonce | — |
| reprendre une annotation de la carte : la compléter, la fermer, la rouvrir | C puis ↑, Entrée | — |
| l'annotation en attente suivante, précédente ; la liste, l'export et la sauvegarde | N, Maj+N ; L | — |
| rendre à la page les réponses d'une session, ou une sauvegarde | dans la liste, Ctrl+V colle le texte | déposer le fichier sur la page |
| agrandir, réduire, taille normale | Ctrl (⌘) avec + − 0, ou le pincement | — |
| plein écran | F ; Échap en sort | — |
| l'aide | ? | — |
| amener une carte au front | un clic sur la carte | — |
| mettre une pile, ou le parcours, au premier plan | appuyer dessus | — |
| déplacer le parcours | glisser sa bande | — |
| déplacer une carte seule, ou toute sa pile ; la remettre dans la pile d'où elle vient | glisser une bande, Maj + glisser (voir la table plus haut) | — |
| une seule pile, le parcours à sa place | R, « ranger » dans l'en-tête | — |

Un clic sur un appel y entre ; sur un autre nom, il mène à sa définition ; dans une autre carte que
le front, celle-ci passe d'abord au front.

## Annoter

C et un chiffre : 1 le commentaire manque ou n'est pas clair, 2 le code n'est pas clair, 3 les deux ne disent
pas la même chose ou un défaut est soupçonné, 4 compris, 5 pas compris. Les trois premiers sont des remarques,
autant qu'on veut par carte ; les deux derniers un verdict, un seul par carte, le dernier donné. Rien ne bouge :
ni la carte, ni la ligne lue, ni le défilement, ni le parcours. Les chiffres sont reconnus à la place de la touche,
avec ou sans Maj. Tout autre texte commence une note ; si elle commence par un chiffre, ou par le « é » d'un clavier
français, appuyer d'abord sur Entrée.

La bande de la carte dit le verdict et les remarques ; un trait dans la marge, les lignes annotées. Le pointeur
posé dessus montre la note.

**D'une version à l'autre.** Une annotation retient deux condensés de ce qui a été lu, celui du code et celui des
commentaires, qui ne dépendent pas de la mise en page. Dans une autre version, elle est « à revoir » si l'un a
changé ; « code » et « compris » ne regardent que le code. Une fonction renommée ou déplacée garde les siennes ;
celles d'une fonction qui n'est plus là restent dans la liste, « sans objet ». Les lignes citées sont cherchées par
leur texte.

**La liste** (L) les range par état, et dit combien de fonctions sont comprises. « Sauvegarder » écrit
toutes les annotations du projet dans un fichier JSON ; relu dans un autre navigateur, il se réunit à celles qui y
sont, et le relire deux fois ne change rien. Les annotations restent dans ce navigateur, qui peut les perdre : la liste
dit combien n'ont pas été sauvegardées.

**L'aller-retour avec une session.** La liste range les demandes en lots, un fichier Markdown chacun, à exporter
ou à copier : « commentaires » (n'écrire que des commentaires), « code à clarifier » (à comportement inchangé), « à
instruire » (chercher ce qui est vrai, sans rien corriger), « à corriger » (réparer un défaut confirmé). Chaque fichier commence par sa consigne, et dit comment
répondre :

```text
- réponse : fait, 4be19c2
- réponse : conclu, le commentaire — pourquoi
- réponse : refusé — la raison
- réponse : question — ce qu'il faut savoir
```

Le fichier complété se dépose sur la page, se choisit depuis la liste, ou s'y colle. La page dit ce qu'elle a lu,
nomme ce qui manque ou ne se lit pas, et place les demandes répondues en tête : N mène de l'une à l'autre, avec la
réponse à côté. Pour « fait », elle dit ce qui a changé dans la version ouverte, et propose d'ouvrir le commit nommé si
ce n'est pas celui-là. C puis ↑ et Entrée : fermer, ou rouvrir en disant pourquoi, ou, quand la
réponse conclut que la faute est dans le code, la faire corriger ; la demande repart alors avec le
prochain fichier, précédée de ce qui a été dit. Aucune réponse ne ferme une demande.

## Tirer au sort

T ouvre le tirage : tant de fonctions, tirées parmi toutes celles que les départs atteignent, hors infrastructure.
La graine vient du navigateur, au clic. Il faut que tout le projet soit lu.

Tant qu'un tirage est en cours, l'en-tête dit « Tirage : 7 sur 30 » et N ouvre la première fonction qui reste à
lire, par le plus court chemin depuis le départ. On lit et on annote comme d'habitude : la fonction est lue quand elle
a son verdict (C 4 ou C 5) ; C 6 la passe, sans la remplacer. Maj+N revient à la précédente. Le temps est mesuré
jusqu'au verdict, sauf quand la page est cachée ou après deux minutes sans un geste ; un clic sur ce temps, dans le
panneau, le corrige. « Suspendre » rend N aux annotations, « Reprendre » le ramène au tirage, « Clore » compte ce qui
reste comme passé.

Le bilan dit, pour quatre critères, combien de fonctions sont en défaut sur combien, combien d'inconnues, et entre
quelles bornes est la part des fonctions en défaut du programme entier, à 95 %. Passer une fonction élargit
l'intervalle. « Défaut confirmé » se remplit après coup, quand les réponses des sessions reviennent et que le lecteur
les accepte. Tous les tirages sont gardés, même abandonnés, avec les annotations et dans la même sauvegarde.

Le bilan s'exporte, avec une ligne `ariane-tirage/1 …` qui, collée dans « Rejouer un tirage » par un autre lecteur,
fait lire les mêmes fonctions.

On peut aussi tirer des **lignes**, et lire la fonction de chacune : les longues sortent plus souvent, et le bilan
parle alors de la part du code, et non de la part des fonctions.

## Depuis ma dernière visite

La première version d'un projet lue en entier dans ce navigateur est prise comme **version vue**. Quand on en ouvre une
plus récente, l'en-tête dit combien de fonctions sont nouvelles, changées ou recommentées, et la bande de chaque
carte dit son état. « Commentaire à revoir » veut dire que le code a changé et que son commentaire est resté le même.

N mène au changement suivant, Maj+N au précédent, dans l'ordre du déroulé. D ouvre la liste : ce qu'il y a à lire, ce
qui est retiré, ce qui n'a changé que de nom ou de fichier, et les déclarations. « L'ancienne » ouvre la même fonction dans la
version vue, dans un autre onglet. « Suspendre » rend N aux annotations ; choisir une annotation dans sa liste aussi.

« Tout marquer comme vu » prend la version ouverte comme version vue ; on peut l'annuler aussitôt. Pour comparer avec
une version de son choix : l'ouvrir, la marquer comme vue, puis rouvrir la récente. Il y a une version vue par projet et par
réglages. Ses empreintes et ses textes sont gardés dans le navigateur ; ils ne sont pas dans la sauvegarde des annotations.

Une carte changée s'ouvre par N à son premier **endroit** changé. Un trait marque les lignes nouvelles ou changées, un fond
pâle ce qui y est nouveau, une encoche l'endroit où des lignes ont été ôtées. E mène à l'endroit suivant de la carte, Maj+E
au précédent. A montre ou cache les anciennes lignes, au-dessus de chaque endroit. Une mise en page refaite ne marque rien.
Une version vue par une Ariane plus ancienne n'a pas de texte : la rouvrir une fois la complète.

Une fonction qui a reçu un autre nom, un autre fichier ou un autre paramètre est retrouvée, si rien d'autre ne peut lui
être confondu. Sinon elle est dite retirée, et l'autre nouvelle.

## Les juges de la page

Ceux qui demandent un navigateur passent dans Chromium, dans Firefox ou dans WebKitGTK, le moteur de Safari pour Linux :

```bash
BROWSER=firefox node tests/app.js links zoom
```

`tests/browser.js` lance celui que nomme `BROWSER` (`chromium` si rien n'est dit). Firefox est celui de Mozilla, dans
`/usr/bin/firefox`. WebKitGTK demande les paquets `webkit2gtk-driver`, `xvfb` et `openssl` ; `tests/webkit.js` lui donne
l'interface de Playwright dont les juges se servent. Ce n'est pas Safari : ce qu'Apple y ajoute n'est pas jugé. Hors de
Chromium, le choix d'un dossier dans la fenêtre du système ne l'est pas non plus.

Le juge des annotations, `tests/notes.js`, passe sans navigateur : les empreintes sur des changements plantés, ce qui
est à revoir, les lignes citées, toutes les suites d'événements jusqu'à cinq, la réunion de deux copies dans tous les
ordres, une sauvegarde abîmée au hasard, des fichiers de demandes répondus de plusieurs façons, abîmés, ou pleins de
fausses réponses. `tests/prints.py` compare les empreintes de la page à celles d'un programme
écrit à part, sur tous les textes d'un modèle.

Le juge du tirage, `tests/draw.js`, passe sans navigateur aussi : chaque fonction, chaque paire et chaque ligne
sortent aussi souvent que prévu sur des milliers de graines ; ce qui compte pour un bilan, cas par cas ; passer une
fonction ne resserre jamais un intervalle ; le temps ; la ligne qui rejoue ; une sauvegarde abîmée. `tests/draw.py`
refait à part, en Python, les tirages, le compte des lignes de code et les bornes, en nombres exacts, et calcule
que l'intervalle contient la vraie valeur au moins 95 fois sur 100.

Le juge de la comparaison, `tests/since.js`, passe sans navigateur aussi : chaque règle, puis la définition vérifiée sur
des versions tirées au hasard. `tests/since.py` plante des changements connus dans un vrai modèle ; entre deux modèles
du même projet, il refait la comparaison à part et vérifie qu'elle concorde avec les textes.

Le juge de l'application, `tests/app.js`, joue GitHub et ferme le réseau : toute requête qui irait ailleurs
qu'au site et au projet demandé est un échec. Il vérifie la page vide, l'adresse et le partage, la lecture à
mesure, les réglages, le zoom, le disque, les annotations, ce qui a changé depuis la version vue, le tirage au sort, un dépôt privé, un modèle préparé d'avance, et un projet
hostile dont les noms et les fichiers contiennent des scripts. Sa tête dit ses parties, une par une.

Le juge de la table, `tests/pile.js`, fait un parcours au hasard (entrer, avancer, fermer le front par Échap,
par sa croix ou après le dernier appel, amener une carte au front d'un clic, fermer une autre carte
par sa croix, glisser des cartes et des piles, les remettre dans leur pile, les lâcher sur une autre,
R) et vérifie :

- que le parcours est défait en remontant le temps et se rejoue au même endroit ;
- qu'il n'y a pas de post-it de la ligne lue (une bulle ne porte que des commentaires), que le
  post-it du haut d'une carte est son commentaire seul (ou ses deux commentaires, le second sous son
  fichier et sa ligne, et seulement si chacun dit quelque chose de plus), mot pour mot, ou rien, qu'un post-it qui ne
  montre pas tout le dit et se déplie, que sa bande nomme son fichier,
  et qu'une carte n'est pas plus large que 120 colonnes de code ;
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
  autres restent dans leur pile, dans leur ordre), avec Maj toute sa pile, qu'une carte lâchée sur
  la bande de la pile d'où elle vient y reprend sa place, cette bande marquée et « remettre ici »
  affiché tant que le pointeur y est, qu'aucune autre pile n'est marquée ni ne reçoit de carte, et
  qu'une carte ou une pile glissée sans être remise ne change la largeur d'aucune carte ;
- que chaque nom de la carte au front est dessiné là où les faits le mettent, tel qu'il est écrit,
  de sa sorte, souligné s'il est affecté, et lien s'il mène quelque part (ou sous un appel au même
  endroit, ou qui le contient), et qu'aucun autre ne l'est ; que les lignes non compilées, et elles seules, sont grises ; qu'un nom suivi depuis le front donne la carte de sa
  définition, posée sur lui, lue à la ligne de la définition (le curseur sur le champ nommé, pour
  un champ), ou, dans la carte elle-même, la lecture à sa ligne ; que les écrivains puis les
  lecteurs d'un champ sont parmi les liens de sa ligne, comme les faits les donnent, et qu'une
  fonction ouverte depuis là est lue à une ligne où elle l'écrit ou le nomme ; que fermer une carte
  ouverte par un nom ramène sur la ligne du nom, le curseur intact, et fermer une carte ouverte
  depuis un champ sur ce champ.

Les scénarios qui suivent ne supposent rien de la fonction d'entrée. Chacun part d'une carte qu'il
trouve depuis l'entrée, en descendant ses appels dans l'ordre du texte (la première méthode à un
choix ; quatre cartes au plus, puis six, puis huit s'il le faut ; six pour les chemins) : la première qui a ce que le scénario demande, l'entrée elle-même si
elle l'a. Ses vérifications se comptent depuis cette carte et non depuis l'entrée. Si le juge ne
trouve pas de telle carte, il passe au scénario suivant, et le dit à la fin : ce projet n'avait pas de quoi le
juger (`ALL=1` en fait un échec). Il essaie d'abord les cartes de 300 lignes au plus.

La recherche d'abord : chaque nom qu'on peut chercher a un chemin depuis l'entrée ; chaque
carte d'un chemin s'ouvre depuis la précédente par un appel ou un nom que le modèle y met (ou en est la
classe) ; aucun appel du modèle ne rend un chemin plus court ; des noms de chaque sorte, ouverts,
donnent les cartes de leur chemin en un mouvement, lus à leur définition, sans fermer les autres ni en
ouvrir deux fois, et ⌘Z défait tout d'un coup ; au clavier, les lettres sont tapées et les flèches
choisissent sans que la carte bouge, la liste a exactement les noms qui contiennent les mots, dans
l'ordre dit, et Entrée, un clic, Échap et un clic ailleurs font ce qu'ils disent.

Puis d'une carte à sa voisine : le juge calcule de son côté, à partir du modèle, ce que la carte
appelante ouvre avant et après, et vérifie que la flèche le nomme (sa ligne, sa condition) et que la
touche ou le clic y va, en un mouvement, à la place de la carte quittée, dans sa pile, où qu'elle soit,
les cartes ouvertes depuis elle fermées et les autres gardées. Il va ainsi de la première voisine à la
dernière et revient, depuis des appels, des noms, des champs et des fonctions qui utilisent un champ ;
renonce à un choix de méthode ; clique deux fois de suite sur la flèche, dans une fenêtre plus petite que
la carte ; sort la carte de sa pile, passe à la voisine, revient, repart et remet la voisine dans la
pile ; et retrouve une voisine déjà ouverte au lieu de l'ouvrir deux fois. Le parcours au hasard y va
aussi.

Un scénario vérifie plusieurs chemins à la fois, à partir d'un chemin de six cartes dont la troisième
a encore un appel après celui qui a ouvert la quatrième : une carte sortie de sa pile, amenée au
front, une carte ouverte depuis elle et posée sur elle pendant que les cartes de l'autre chemin
restent ouvertes, le liseré qui suit le front d'un chemin à l'autre, ⌘Z et ⌘⇧Z, Échap qui ferme le
front sans toucher l'autre chemin, la croix d'une carte de l'autre chemin, une carte du milieu remise
à sa place, deux cartes sorties et remises dans l'ordre inverse, une carte lâchée sur une pile qui
n'est pas la sienne, une carte remise dans la pile où la sienne est retournée, R, et Entrée sur
l'appel d'une carte déjà ouverte ; la page rechargée avec son état gardé, les piles comme elles
étaient, et une carte encore remise à sa place ; puis le parcours : appuyer dessus le
met devant les piles, sa bande le déplace, sans changer l'arbre, le front ni le temps, un clic dedans
remonte le temps et le laisse devant, appuyer sur une carte remet sa pile devant lui, et R le
remet à sa place. Puis les noms : avec `ariane-model/3`, que chaque nom de chaque texte du modèle
mène à sa définition ; depuis la première carte qui nomme une fonction, une classe et une variable
locale, un nom de chaque sorte qu'elle a suivi (le premier d'un clic), la carte de sa définition
posée sur elle et lue à sa ligne, Échap ; puis de même au clavier : → jusqu'au nom, Entrée, Échap, le
nom de nouveau marqué, et → au lien suivant. Puis les données, depuis la première carte qui nomme un
champ, à la première ligne qui le nomme : Maj+Entrée et le choix, la carte de la classe, le curseur
sur le champ, Maj+→ puis Maj+← (l'inverse sur le dernier champ ; une classe d'un seul champ n'en
bouge pas), ← → de lien en lien dans la carte de classe,
une fonction ouverte depuis les liens du champ, Échap deux fois, Espace sur une carte de
déclaration qui ne lance rien, ⌘Z jusqu'avant les données et ⌘⇧Z. Sur une table large, une carte a
120 colonnes de code, et un texte qui n'en a pas plus y tient ; de même dans une page chargée dans un
cadre caché, puis montrée. Puis les touches, sur trois cartes.
Sur la première qui a des lignes de commentaire en bulles entre deux lignes montrées, une première
ligne sans appel et une ligne de plusieurs appels : ↑ ↓ parcourent les lignes montrées, sans les
lignes de commentaire en bulles, sans changer le parcours ni le temps ; Maj+← et Maj+→ vont d'appel
en appel dans l'ordre du texte, sur une même ligne aussi, et ne bougent pas au-delà du premier et du
dernier ; ← → passent une fois, dans l'ordre, par chaque lien dessiné dans la carte, sauf les
locales et les noms à leur propre définition, le temps ne bougeant que sur un appel ; Entrée ne fait
rien sur une ligne sans lien marqué. Au premier appel virtuel : Entrée offre le
choix d'une méthode, Échap ferme ce choix seul, ↓ et Entrée prennent la deuxième méthode, 1 la
première. Sur la première carte qui a une ligne sans appel entre deux appels : depuis cette ligne,
Maj+→ va au premier appel qui la suit et Maj+← au dernier qui la précède ; Entrée entre dans l'appel de la
ligne, Échap en ressort, l'appel parcouru ; ⌘Z (Ctrl+Z) et ⌘⇧Z (Ctrl+Maj+Z) défont et refont ; la
manette fait de même. Enfin, aucun commentaire n'est perdu quand on les met à part (chaque ligne
de commentaire de chaque corps va avec une ligne de code, chaque ligne qui en a est marquée, la
bulle du curseur paraît quand sa ligne en a, et B redonne toutes les lignes), et une longue lecture
automatique ne lève pas d'erreur. `WALK=60 TICKS=200 node tests/pile.js page.html`
raccourcit les deux parcours. `SCENES=0` laisse les scénarios, `SCENES=search` ne garde que celui de
la recherche, `SCENES=beside` que celui des voisines, `SCENES=notes` que ceux des commentaires, `SCENES=draw` que ceux du tirage (trente fonctions, puis trente lignes, lues jusqu'au bout), `SCENES=others` que les autres, `WALK=0 TICKS=0`
laisse les parcours : les
parties, indépendantes, peuvent être lancées en même temps. Sur chaque carte du parcours au hasard,
les arrêts de ← → sont comparés aux liens dessinés, sauf les locales et les noms à leur propre
définition.

---
title: Voir ce que fait le compilateur
subtitle: spécification v0, pour discussion, d'un outil qui montre dans un navigateur web la suite des traitements du compilateur Faust, chacun déroulé en ses propres traitements jusqu'aux fonctions et à leurs lignes, en disant à chaque niveau à quoi il sert et comment il est fait
author: Yann Orlarey
organization: EMERAUDE (GRAME/INRIA/INSA)
date: 17 décembre 2026, révisée le 18 décembre 2026
document-style: note-a4
language: fr
---

::: toc+
- **Le besoin** — ne plus lire chaque ligne, et pouvoir toujours comprendre ce que fait le compilateur.
- **Le déroulé** — une suite de traitements, dont chacun se déroule à son tour, jusqu'aux lignes.
- **Pourquoi et comment** — les deux questions posées à chaque niveau ; ce qui est mesuré, ce qui est écrit.
- **D'où viennent les faits** — le texte, l'exécution, l'historique, et pourquoi il faut les deux premiers.
- **Ce que le compilateur dit déjà de lui-même** — les marqueurs de `-time`, mesurés.
- **Le modèle** — les pas, le déroulé du texte, le déroulé exécuté, la fiche d'un pas.
- **Les vues** — le déroulé, le plan, la fiche, depuis la dernière visite, les options.
- **La navigation** — se déplacer dans le déroulé comme dans un jeu.
  - **Le paysage** — les couches, le pas courant, ce qu'on voit autour.
  - **Les quatre déplacements** — avancer, reculer, descendre, remonter, et ce qui les défait.
  - **Les sauts** — un nom dans les lignes, la récursion, les autres appels, les marqueurs, la recherche.
  - **Les noms et leurs définitions** — ce que chaque nom désigne, où il mène, appel ou référence.
  - **Où l'on entre** — la dernière position, le premier changement, un lien, la recherche.
  - **Les touches** — le clavier et la manette.
- **Les commentaires à écrire** — l'outil sans IA, et la boucle qui fait écrire les commentaires manquants.
  - **Marquer en naviguant** — « il manque un commentaire », avec une note.
  - **La liste** — ce qui est à commenter, exporté dans un fichier.
  - **La session** — Claude Code ou VS Code écrit les commentaires, et rien d'autre.
  - **La relecture** — les commentaires nouveaux, relus en naviguant.
- **Ce qui existe ailleurs** — graphes d'appels, graphes de flammes, explorateurs, programmation lettrée.
- **Les juges de l'outil** — comment savoir que la carte dit vrai.
- **Le plan** — les étapes, de la moins chère à la plus longue.
- **Ce qui reste ouvert** — les décisions à prendre.
:::

# Le besoin

Le compilateur Faust est maintenant écrit en grande partie par des sessions d'IA. Elles écrivent
plus vite qu'un humain ne peut lire. Relire chaque ligne n'a donc plus de sens, et des parties du
compilateur n'ont jamais été lues par son développeur.

Il reste nécessaire de savoir ce que fait le compilateur. Pas en permanence, mais de temps en
temps, et à la profondeur qu'on choisit : la suite des grandes étapes, puis l'intérieur d'une
étape, puis l'intérieur d'une fonction, jusqu'à ses lignes.

[LA-CONFIANCE.md](https://github.com/orlarey/faust-migration/blob/main/LA-CONFIANCE.md) dit comment juger que le compilateur est juste. Cet outil
répond à une autre question. Les juges disent si le code produit est bon ; la vue dit si le
compilateur est celui qu'on veut : les bons traitements, dans le bon ordre, un seul mécanisme par
idée.

Une règle d'écriture du code guide tout le reste. Pour chaque fonction, et pour chaque partie d'une
fonction, on doit toujours pouvoir comprendre deux choses :

Pourquoi
:   à quoi sert cette fonction, cette partie du code.

Comment
:   comment elle est faite.

L'outil doit permettre de répondre à cinq questions, sans lire le code ligne à ligne :

1. Que fait le compilateur, du texte `.dsp` au texte C++, au niveau de détail choisi ?
2. À quoi sert ce traitement, et comment est-il fait ? En descendant d'un niveau, jusqu'aux lignes.
3. Qu'est-ce qui a changé depuis ma dernière visite ?
4. Que change cette option : quels traitements elle ajoute, retire ou remplace ?
5. Quelles parties du code le corpus n'exécute jamais ?

L'outil s'appelle **Ariane**, pour le fil qui ramène de tout endroit du déroulé à son entrée. Il
vit dans le dépôt `orlarey/ariane`, et ses spécifications dans le répertoire `specification/`.

L'outil est une page web statique, ouverte dans un navigateur. Elle lit un fichier produit par
l'extraction ; elle ne demande ni serveur ni IA. C'est le choix du tableau de bord
([DASHBOARD-SPEC.md](https://github.com/orlarey/faust-migration/blob/main/DASHBOARD-SPEC.md)) et de la maquette du graphe des signaux
(`graphe-hierarchique/` dans faust-migration).

# Le déroulé

Le compilateur est une suite de traitements. Chaque traitement est lui-même une suite de
traitements, et ainsi de suite, jusqu'aux fonctions qui ne font plus qu'un calcul. L'objet central
de l'outil est cette suite emboîtée ; on l'appelle le **déroulé**.

Voici ses premiers niveaux, d'après la table des phases de
[VISITE-7-LES-OPTIONS-ET-LES-PHASES.md](https://github.com/orlarey/faust-migration/blob/main/VISITE-7-LES-OPTIONS-ET-LES-PHASES.md), pour le
générateur ocpp :

```tree "le déroulé du compilateur, premiers niveaux (générateur ocpp)"
compilation d'un programme
  options                   lit la ligne de commande
  analyse                   lit le texte et les bibliothèques
  évaluation                réduit à des primitives
  propagation               fait des sorties des signaux
  compilation ocpp
    forme normale           l'écriture canonique
      deBruijn2Sym          nomme les groupes récursifs
      normalizeRecGroups    les découpe en composantes
      simplify              sommes de monômes, FIR
      revealIIR             reconnaît les filtres IIR
      ...
    préparation             constantes, certification
      ...
    émission                ordre, code, texte de la classe
      ...
```

Aujourd'hui cette table est écrite à la main. Elle a coûté un document entier, et ses numéros de
ligne vieillissent à chaque modification. L'outil la produit à partir du code, à jour, et la
prolonge vers le bas sans limite : sous `simplify`, les fonctions que `simplify` appelle, dans
l'ordre où il les appelle, puis leurs propres appels, jusqu'aux lignes.

Trois difficultés viennent du code lui-même. L'outil doit les traiter explicitement.

La récursion
:   les parcours d'arbres de signaux s'appellent eux-mêmes. Un appel récursif est montré comme un
    retour à l'ancêtre qui porte la même fonction ; il n'est pas déroulé une seconde fois.

L'infrastructure
:   les constructeurs d'arbres, le partage des nœuds (hash-consing), les propriétés attachées aux
    arbres, la bibliothèque standard du C++. Ces fonctions sont le vocabulaire du compilateur,
    pas ses traitements. Elles sont cachées par défaut, et visibles à la demande.

Les appels indirects
:   les visiteurs, les algèbres et les méthodes virtuelles. Le texte d'un parcours écrit
    `self(sig)` ; seule l'exécution dit quelle fonction tourne réellement, et pour quels signaux.

# Pourquoi et comment

Chaque nœud du déroulé, à tout niveau, répond aux deux questions.

Le **comment** d'un nœud est d'abord la suite de ses pas : les traitements qu'il fait, dans
l'ordre, chacun avec son pourquoi. Lire les pourquoi des enfants, dans l'ordre, explique comment
le parent est fait. Le comment d'un niveau est la suite des pourquoi du niveau suivant. C'est ce
qui rend le déroulé lisible sans lire le code. Quand la suite des pas ne suffit pas (une méthode,
un invariant, un choix entre deux algorithmes), le commentaire le dit en mots. Au dernier niveau,
le comment, ce sont les lignes.

Le **pourquoi** ne peut pas être extrait du code. Il est écrit, par un humain ou par une session,
dans le commentaire qui précède la fonction ou la partie de fonction ; en anglais, comme tous les
commentaires des sources. L'outil l'affiche ; il ne l'invente pas. Quand plusieurs blocs de
commentaire se suivent au-dessus d'une déclaration, le sien est le dernier qui a du texte, celui qui
la touche : les autres sont des titres de section, ou des commentaires restés là d'une autre fonction.
Un bloc est un `/* … */`, ou une suite de lignes `//`.

Une fonction, une classe ou une variable peut être déclarée à plusieurs endroits, chacun avec son
commentaire. L'outil montre d'abord celui de la définition, puisque c'est elle qu'il affiche : le
commentaire qui la touche, au-dessus d'elle ou au bout de sa ligne. Celui d'une autre déclaration (un
prototype, dans un en-tête) vient ensuite, avec son fichier et sa ligne. Un seul suffit quand il
contient tous les mots de l'autre, dans le même ordre, ou quand l'autre n'est qu'un titre de moins de
trois mots.

D'où un principe, qui vient de [LA-CONFIANCE.md](https://github.com/orlarey/faust-migration/blob/main/LA-CONFIANCE.md) : **ce qui peut être mesuré
est mesuré, ce qui doit être écrit est écrit dans le code**. La structure du déroulé, les ordres,
les conditions, les nombres d'exécutions sont extraits mécaniquement, et ne peuvent donc pas
mentir sur le code. Les pourquoi sont versionnés avec le code, relus avec lui, et l'outil montre
leur état :

Manquant
:   la fonction n'a pas de commentaire qui dise à quoi elle sert. Un bandeau de moins de trois
    mots, comme « accessors » ou « printing », nomme un groupe et ne compte pas. L'outil en fait
    la liste, en commençant par les fonctions les plus exécutées et les plus longues.

À revoir
:   le corps de la fonction a changé après son commentaire (d'après git). Le commentaire peut
    être périmé.

Demandé
:   le lecteur a marqué le pas en naviguant : le commentaire manque ou ne lui suffit
    pas. Sa note dit ce qu'il n'a pas compris.

Présent
:   le commentaire existe et est au moins aussi récent que le corps.

L'outil web n'utilise pas d'IA. Il n'affiche pas de résumé produit au moment de la lecture : un
tel résumé ne serait relu par personne, changerait d'une lecture à l'autre, et partagerait les
malentendus du code qu'il résume. Les commentaires manquants s'écrivent à part, dans une session
de Claude Code ou de VS Code, à partir d'une liste que l'outil exporte (voir « Les commentaires
à écrire »). Une fois committés, ils font partie du code, et l'outil les montre comme les autres.
Écrire ces commentaires a d'ailleurs une valeur propre : un passage qui résiste à l'explication
signale souvent un trou dans la connaissance.

# D'où viennent les faits

Trois sources, de nature différente.

Le texte
:   les sources du compilateur, lues par libclang (la bibliothèque d'analyse de clang) avec la
    liste des commandes de compilation (`compile_commands.json`). Pour chaque fonction : son
    identifiant stable (l'USR, *Unified Symbol Resolution*, que clang donne à chaque déclaration
    et qui est le même dans toutes les unités de compilation), son fichier et ses lignes, le
    commentaire qui la précède, et les appels de son corps dans l'ordre du texte, chacun avec les
    conditions qui le gardent (les `if`, les boucles, les `switch` qui l'entourent). Enfin, pour
    chaque nom de ses lignes, la déclaration à laquelle il renvoie.

L'exécution
:   un compilateur construit avec l'instrumentation des fonctions (`-finstrument-functions`) :
    à l'entrée et à la sortie de chaque fonction, le code appelle deux fonctions d'observation,
    qui reçoivent l'adresse de la fonction et celle du site d'appel. Une petite bibliothèque
    enregistre les chemins d'appels, avec le nombre d'entrées et le temps. On compile un corpus
    (par défaut, les programmes de la suite d'impulsions) avec un jeu d'options. Les lignes
    exécutées, plus fines, viennent d'une seconde instrumentation, la couverture par source de
    clang (`-fprofile-instr-generate -fcoverage-mapping`, lue par `llvm-cov`).

L'historique
:   git : pour chaque fonction, le dernier commit qui a changé son corps et celui qui a changé
    son commentaire ; entre deux versions, ce qui a été ajouté, modifié, retiré.

Les deux premières sources sont nécessaires l'une à l'autre. Le texte montre tous les chemins
possibles, y compris ceux des options inactives et le code que le corpus n'atteint jamais ; il ne
sait pas résoudre un appel à travers un visiteur ou une algèbre. L'exécution résout ces appels et
dit ce qui se passe vraiment ; elle ne voit pas ce qui ne s'exécute pas. Une vue faite de
l'exécution seule cacherait le code non testé ; une vue faite du texte seul s'arrêterait à chaque
`self(sig)`.

Un nœud est identifié par l'USR de sa fonction, et un pas par la fonction qui le contient et son
rang dans le corps. Un numéro de ligne n'est jamais un identifiant : il change à chaque
modification au-dessus de lui. C'est ce qui permet de comparer deux versions.

```mermaid
flowchart LR
  S["sources du compilateur<br/>compile_commands.json"] --> T["lecture du texte<br/>(libclang)"]
  B["compilateur instrumenté"] --> X["compilation du corpus"]
  G["historique git"] --> M
  T --> M["modèle<br/>un fichier par version"]
  X --> M
  M --> P["page web statique<br/>(navigateur)"]
```

# Ce que le compilateur dit déjà de lui-même

L'option `-time` imprime, à la fin de chaque phase marquée dans le code, une ligne
`end <nom> (duration : <secondes>)`, indentée selon la profondeur. Ces marqueurs forment déjà le
haut d'un déroulé exécuté. La campagne de temps de compilation du 27 septembre 2026
(`temps-compilation/campagne-20260927/` dans faust-migration : faust dd7873809, version 2.88.1, Mac M1, 368
programmes, trois tours) permet de mesurer ce qu'ils couvrent. Les chiffres ci-dessous sont ceux du
jeu `-lang ocpp -double`.

```tsv
constat	mesure	conséquence
les phases de premier niveau	parser, evaluation, propagation, generateCode	le haut du déroulé existe
noms distincts	33 (en remplaçant les nombres par N)	un vocabulaire petit, lisible
des noms qui portent des données	« eta iteration N : N projection(s) harvested », « eta fixpoint : N iteration(s), N -> N recursive group(s) »	un nom est aussi un compte rendu ; il ne peut pas servir d'identifiant
un même nom à plusieurs places	« L4 typeAnnotation » quatre fois dans simplifyToNormalForm, « Cast and Promotion » deux fois	le nom ne désigne pas le pas
le temps de generateCode hors de toute sous-phase marquée	33,6 s sur 77,8 s, soit 43 %	l'émission (ordonnancement, code de chaque signal, impression) n'a pas de marqueur
le temps de normalizeFixpoint hors de ses sous-phases	9,3 s, soit 12 % de generateCode	une boucle de point fixe dont l'intérieur n'est pas nommé
```

Ces données datent de septembre ; des marqueurs ont pu être ajoutés depuis, et la mesure est à
refaire sur la tête de la branche. Le constat de principe demeure : les marqueurs sont des
étiquettes de chronomètre, pas des identifiants. Ils sont un bon point de départ pour le haut du
déroulé, mais l'outil ne peut pas compter sur eux pour être complet. L'instrumentation des
fonctions donne le reste.

# Le modèle

::: definition [Pas]
Un **pas** est un traitement fait par un nœud, à un rang donné. C'est l'un de trois objets :
un appel écrit dans le corps d'une fonction ; une phase marquée (un marqueur de `-time`) ; un bloc
d'une longue fonction, introduit par un commentaire de pas. Chaque pas porte les conditions qui
le gardent.
:::

Une phase marquée contient les pas du corps compris entre son `startTiming` et son `endTiming`.
Une fonction nommée sans être appelée, passée comme valeur à une autre fonction, est aussi un pas
de type appel : le texte dit qu'elle sera appelée, pas quand. C'est le cas de la compilation
elle-même, que `createFactory` confie à un thread par un pointeur de fonction ; sans cette règle,
le déroulé du texte s'arrêterait à `pthread_create`.

La troisième forme existe parce que certaines fonctions sont longues et que leurs étapes sont des
blocs de code, pas des appels. La table de VISITE-7 en donne un exemple : « graphe et arêtes
souples », lignes 5023 à 5082 de `compile_scal.cpp`, est une étape de l'émission qui n'est pas une
fonction. Un commentaire de pas, d'une forme à fixer, nomme ce bloc et dit à quoi il sert.

::: definition [Déroulé du texte]
Le **déroulé du texte** d'une fonction f est la suite des pas de son corps, dans l'ordre du texte.
On le prolonge en remplaçant chaque appel à une fonction g par le déroulé du texte de g. On
s'arrête sur une fonction de l'infrastructure, sur une fonction déjà présente sur le chemin
(récursion), et sur un appel indirect, dont on donne alors les cibles possibles : les méthodes
qui redéfinissent la méthode appelée, et la méthode appelée elle-même si elle a un corps.
:::

::: definition [Déroulé exécuté]
Pendant la compilation du corpus, chaque entrée dans une fonction g se produit sous un chemin
d'appels $\pi = f_0 f_1 \cdots f_k$, de `main` à l'appelant. Ce chemin est d'abord privé des
fonctions de l'infrastructure $I$ : on garde la sous-suite $\pi_{\bar I}$. Il est ensuite replié
sur la récursion :

```math
\mathrm{replie}(\pi \cdot g) =
  \begin{cases}
    f_0 \cdots f_i & \text{si } g = f_i, \text{ pour le plus petit tel } i \\
    \pi \cdot g & \text{si } g \text{ n'apparaît pas dans } \pi
  \end{cases}
```

Le **déroulé exécuté** est l'arbre des chemins repliés, chaque nœud portant le nombre d'entrées et
le temps inclusif. C'est l'arbre des contextes d'appel (*calling context tree*) d'Ammons, Ball et
Larus (PLDI 1997), replié sur la récursion et vu au-dessus de l'infrastructure.
:::

Un appel de l'infrastructure vers le compilateur (un parcours de tlib qui appelle la méthode d'un
visiteur) est ainsi rattaché à l'ancêtre le plus proche qui n'est pas de l'infrastructure. Le temps
passé dans l'infrastructure compte dans le temps propre de cet ancêtre.

Les deux déroulés se rejoignent par les sites d'appel. Chaque entrée observée connaît l'adresse
de son site d'appel ; les informations de débogage donnent sa ligne et sa colonne ; libclang donne
le pas du texte qui s'y trouve. Un pas du texte reçoit ainsi ses nombres d'exécutions et, s'il est
indirect, ses cibles réelles avec leurs comptes. Un pas du texte que rien n'atteint est montré
comme non exécuté, pour ce corpus et ce jeu d'options.

Ce que l'outil montre d'un pas tient dans une **fiche** :

```tsv
champ	ce qu'il dit	d'où il vient	nature
nom	la fonction, ou le nom du pas marqué	le texte	mesuré
emplacement	le fichier et les lignes	le texte	mesuré
pourquoi	à quoi sert ce pas, en une ou deux phrases	le commentaire qui le précède	écrit
comment	la suite de ses pas, chacun avec son pourquoi	le déroulé	mesuré
comment, en mots	la méthode, quand la suite des pas ne suffit pas	le commentaire	écrit
lignes	le code et ses commentaires, les lignes exécutées marquées, chaque nom lié à sa définition	le texte et la couverture	mesuré
conditions	les options et les tests qui gardent ce pas	le texte	mesuré
exécution	le nombre d'entrées, le temps, les programmes du corpus qui l'atteignent	l'exécution	mesuré
histoire	le dernier changement du corps, celui du commentaire	git	mesuré
état du pourquoi	manquant, à revoir, demandé ou présent	le commentaire, git et les marques du lecteur	mesuré ou marqué
```

# Les vues

Le déroulé
:   la vue principale : un paysage où l'on se déplace comme dans un jeu (voir « La
    navigation »). Chaque pas y montre son nom et la première phrase de son pourquoi. Un pas
    jamais exécuté est grisé ; un pas nouveau ou modifié depuis la dernière visite est marqué.
    Par défaut, les pas d'un même parent ont la même largeur. Une option rend la largeur
    proportionnelle au temps, et fait du paysage un graphe de flammes rangé dans l'ordre des
    traitements.

Le plan
:   la même position, sous forme de liste indentée, comme une table des matières : les
    ancêtres, les pas voisins, les sous-pas, chacun avec son pourquoi. Il suit le déplacement.

La fiche
:   le panneau du pas courant : tous les champs de la table ci-dessus, et les lignes de la
    fonction avec leurs commentaires, les lignes exécutées marquées, chaque nom étant un lien
    vers sa définition. Des liens mènent aux autres appels de la même fonction et à la fonction
    dans le dépôt.

Depuis ma dernière visite
:   le développeur marque une version comme vue. Le déroulé de la version courante est alors
    montré avec ce qui a changé depuis : pas nouveaux, pas modifiés (le corps a changé), pas
    déplacés (l'ordre a changé), pas retirés. Chaque pas porte le nombre de changements qu'il contient ;
    on trouve donc les changements en descendant depuis le haut, ou de marqueur en marqueur.

Les options
:   deux déroulés exécutés du même corpus, avec deux jeux d'options, superposés : les pas qu'une
    option ajoute, ceux qu'elle retire, ceux dont le nombre d'exécutions change. C'est la version
    mesurée de [L-ARBRE-DES-OPTIONS.md](https://github.com/orlarey/faust-migration/blob/main/L-ARBRE-DES-OPTIONS.md) et des tables d'options de
    VISITE-7.

Une vue de plus viendra ensuite : un programme à travers le déroulé, avec la taille de sa
représentation à chaque frontière de phase, et des liens vers les impressions de ces
représentations, comme celles de la maquette `graphe-hierarchique/` de faust-migration.

# La navigation

On se déplace dans le déroulé comme dans un jeu vidéo : on avance, on recule, on descend dans un
traitement, on en remonte. Les quatre flèches du clavier suffisent. Une manette de jeu peut faire
la même chose, car les navigateurs lisent les manettes (l'interface *Gamepad* du W3C).

## Le paysage

Le déroulé est dessiné comme un paysage en couches, une couche par profondeur. Dans une couche,
les pas sont rangés de gauche à droite, dans l'ordre où le compilateur les fait. Les sous-pas d'un
pas sont dans la couche du dessous, sous lui. C'est la disposition des arbres en glaçons
(*icicle*), celle des graphes de flammes ; mais l'ordre de gauche à droite est celui des
traitements, et non l'ordre alphabétique des piles d'appels.

Il y a toujours un pas courant, et la vue est centrée sur lui. On voit ses voisins de gauche et
de droite, ses sous-pas en dessous et ses ancêtres au-dessus, avec de moins en moins de détail à
mesure qu'on s'en éloigne : c'est la vue focus et contexte de Furnas (*Generalized Fisheye
Views*, CHI 1986). Chaque déplacement est animé brièvement, pour que l'œil suive où l'on va
(Heer et Robertson, *Animated Transitions in Statistical Data Graphics*, InfoVis 2007). La fiche
du pas courant est toujours affichée à côté : son pourquoi, ses sous-pas avec leurs pourquoi, son
exécution, ses lignes.

```text
                  ↑  remonter : au pas qui le contient
                  │
  ← reculer ── [ pas courant ] ── avancer →
                  │
                  ↓  descendre : dans ses propres pas
```

## Les quatre déplacements

::: definition [Rang]
Le **rang** d'un pas est la suite des pas de même profondeur, dans l'ordre préfixe du déroulé,
c'est-à-dire de gauche à droite dans le paysage. Les sous-pas d'un pas y sont dans l'ordre du
texte ; les cibles d'un appel indirect, par nombre d'exécutions décroissant.
:::

Avancer et reculer se déplacent dans le rang, et passent d'un parent au suivant sans s'arrêter.
Avancer depuis le dernier pas de la forme normale mène au premier pas de la préparation : on
parcourt ainsi tout le compilateur à une profondeur donnée. Au bout du rang, rien ne bouge.
Descendre mène dans le pas courant ; remonter, au pas qui le contient.

Descendre ne mène pas toujours au premier sous-pas. La navigation garde une mémoire m : pour
chaque pas, le dernier de ses sous-pas où l'on s'est trouvé, ou ⊥ s'il n'y en a pas encore.
Chaque fois qu'un pas y devient courant, m(parent(y)) prend la valeur y. Descendre ramène donc
là d'où l'on était remonté.

```inference (Avancer)
rang(x) = y_1 \cdots y_n; x = y_i; i < n
---
avancer(x) = y_{i+1}
```

```inference (Reculer)
rang(x) = y_1 \cdots y_n; x = y_i; i > 1
---
reculer(x) = y_{i-1}
```

```inference (Remonter)
x \neq racine
---
remonter(x) = parent(x)
```

```inference (Descendre, retour)
m(x) = z; z \neq \bot
---
descendre(x) = z
```

```inference (Descendre, première fois)
m(x) = \bot; enfants(x) = z_1 \cdots z_k; k \geq 1
---
descendre(x) = z_1
```

Un pas sans enfants est le fond du déroulé : y descendre ouvre ses lignes dans la fiche, et
remonter les referme.

::: proposition [Réversibilité]
Chaque flèche se défait par la flèche opposée. Si avancer(x) est défini, reculer(avancer(x)) = x ;
si reculer(x) est défini, avancer(reculer(x)) = x. Si x n'est pas la racine,
descendre(remonter(x)) = x. Si x a des enfants, remonter(descendre(x)) = x.
:::

::: proof
Le rang est une suite : passer de $y_i$ à $y_{i+1}$ puis revenir redonne $y_i$, et de même dans
l'autre sens. Quand x est courant, m(parent(x)) = x. Remonter rend courant parent(x), ce qui ne
change que m(parent(parent(x))) ; descendre rend alors m(parent(x)), c'est-à-dire x. Enfin, le pas
où mène descendre(x) est un enfant de x, et son parent est x.
:::

Avec les flèches, on ne peut donc pas se perdre : ce qu'elles font, elles le défont.

## Les sauts

Tout autre déplacement est un saut. Sauts et flèches entrent dans l'historique du parcours ; les
boutons précédent et suivant du navigateur le parcourent, et défont ou refont exactement
n'importe quel déplacement.

Un nom dans les lignes
:   dans les lignes d'une fonction, et dans tout texte ouvert en suivant un nom, chaque nom est un
    lien vers la définition de ce qu'il nomme : fonction, type, champ, variable, macro (voir « Les
    noms et leurs définitions »). Au survol, il montre la première phrase de son pourquoi. Un appel de fonction écrit
    dans les lignes est un sous-pas du pas courant, sauf s'il appelle l'infrastructure : un clic
    y descend, et le paysage suit. Un clic sur tout autre nom (une fonction de l'infrastructure,
    un type, un champ) ouvre sa définition dans la fiche, avec ses commentaires, sans déplacer le
    pas courant. C'est un détour, d'où l'on revient par le bouton précédent ; dans le détour, les
    noms sont des liens à leur tour.

Le retour d'une récursion
:   un pas qui rappelle une fonction déjà présente plus haut est marqué ↻. Y descendre saute à
    l'ancêtre qui porte cette fonction.

Les autres appels
:   la fiche donne les autres endroits du déroulé où la fonction du pas courant est appelée. En
    choisir un y saute : même fonction, autre contexte, avec ses propres nombres d'exécutions.

Le marqueur suivant
:   N mène au marqueur suivant dans l'ordre du déroulé, Maj+N au précédent. Un filtre choisit les
    marqueurs : les changements depuis la dernière visite, les pourquoi manquants, à revoir ou
    demandés, les commentaires nouveaux à relire, les pas jamais exécutés.

La recherche
:   « / » ouvre la recherche : un nom de fonction ou de phase, ou un mot d'un pourquoi. On saute
    au résultat choisi. Dans la table à cartes, elle porte sur les noms que le modèle définit (sauf
    les locales), et ouvre d'un seul mouvement les cartes du plus court chemin depuis l'entrée : le
    résultat arrive avec ce qui y mène.

Le clic
:   un clic sur un pas du paysage, du plan ou de la carte y saute.

## Les noms et leurs définitions

Une ligne de code nomme des choses du programme : des fonctions, des classes, des champs, des
variables, des types. La navigation est systématique si chaque nom mène au même endroit, quel que
soit le texte où il est écrit : à la définition de ce qu'il nomme. Il n'y a qu'une règle, et elle
vaut dans le corps d'une fonction comme dans la déclaration d'une classe.

::: definition [Entité]
Une **entité** est une déclaration du projet que libclang résout. Les noms qu'il ne résout pas ne
désignent pas d'entité : ceux de la bibliothèque standard et des autres bibliothèques, et tout
nom d'une branche de `#if` que la compilation n'a pas retenue. Ne sont pas non plus des entités
les espaces de noms, les paramètres de patron et les étiquettes. Ces noms sont montrés tels quels.
:::

Ce que libclang résout appelle quatre précisions, pour qu'un nom désigne toujours une
déclaration écrite dans le texte :

Un constructeur
:   dans `Foo(x)`, `new Foo(x)` et `using Foo::Foo;`, `Foo` désigne la classe. L'appel du
    constructeur, quand il est un pas, est dessiné au même endroit.

Un patron
:   le nom d'une instance d'un patron (`P<AudioType>`, `max<int>`, le champ `fNumTable` d'un
    `ArrayNumInst<float>`) désigne le patron, ou le membre du patron : c'est leur texte qui est
    écrit ; l'instance n'en a pas.

Une macro
:   un nom passé à une macro (`faustassert(isList(t))`) est là où il est écrit, bien que libclang
    place son curseur sur la macro. Dans le corps d'une macro, le nom d'une macro la désigne (sa
    dernière définition, comme libclang la résout) ; un autre nom n'y désigne rien, car chaque
    usage de la macro peut le résoudre autrement.

Une locale
:   est déclarée dans un corps ; une classe déclarée dans ce corps peut la nommer
    (`InstructionsCompiler::generateFIR::Ops` nomme les variables de `generateFIR`).

Les sortes d'entités et les textes sont les constructeurs suivants (des identificateurs, donc sans accents) :

```adt
Entite ::= Fonction(f)       (* avec un corps dans le projet *)
         | Classe(c)         (* classe, structure, union *)
         | Enumeration(t)
         | Typedef(t)        (* typedef, using *)
         | Globale(v)
         | Macro(m)
         | Champ(c, x)       (* membre donnée de c *)
         | Methode(c, g)     (* déclarée dans c, sans corps *)
         | Constante(t, k)   (* de l'énumération t *)
         | Locale(f, v)      (* locale ou paramètre de f *)

Texte  ::= Corps(f)          (* de la signature à l'accolade *)
         | Declaration(e)    (* d'une entité qui a un texte *)
```

Les six premières sortes d'entités ont un texte à elles : on peut les ouvrir. Les quatre dernières
sont définies dans le texte d'une autre : un champ dans sa classe, une locale dans sa fonction.

::: definition [Définition d'une entité]
La **définition** déf(e) d'une entité e est un couple (T, l) : le texte T qu'on montre, et la
ligne l de ce texte où se porte la lecture. Un texte est montré avec le commentaire qui le
précède.
:::

```tsv
entité e	texte T de déf(e)	ligne l de déf(e)
`Fonction(f)`	`Corps(f)`	la première
`Classe(c)`, `Enumeration(t)`	`Declaration(c)`, `Declaration(t)`	la première
`Typedef(t)`, `Globale(v)`, `Macro(m)`	leur déclaration ; pour une globale, celle qui porte son commentaire, sinon sa définition	la sienne
`Champ(c, x)`, `Methode(c, g)`	`Declaration(c)`	celle de x, celle de g
`Constante(t, k)`	`Declaration(t)`	celle de k
`Locale(f, v)`	`Corps(f)`	celle de sa déclaration
```

Une méthode qui a un corps dans le projet est une `Fonction` : son nom, écrit dans la déclaration de
sa classe, mène à son corps. Un nom écrit à sa propre définition (le nom d'un champ dans sa
classe, celui d'une fonction dans sa signature) mène à la ligne où il est : il ne fait que poser
la lecture.

Soit noms(T) l'ensemble des noms écrits dans un texte T que libclang résout en une entité, et
résout(n) cette entité. La règle des liens est la suivante :

```inference (Lien)
n ∈ noms(T)
---
lien(n) = \mathsf{déf}(\mathsf{résout}(n))
```

Tout nom de noms(T) est un lien, et aucun autre nom n'en est un. Un lien est de l'une de deux
sortes. Soit I l'ensemble des fonctions de l'infrastructure (`extract/infrastructure.txt`), et
appelé(n) le fait que n est le nom de la fonction appelée par un appel écrit dans un corps, ou
d'une fonction passée comme valeur (voir « Le modèle »).

```inference (Appel)
\mathsf{résout}(n) = Fonction(f); \mathsf{appelé}(n); f ∉ I
---
sorte(n) = appel
```

```inference (Référence)
n ∈ noms(T); ¬(sorte(n) = appel)
---
sorte(n) = \mathsf{référence}
```

Suivre un **appel**, c'est descendre dans le déroulé : un sous-pas dans la vue principale, une
carte posée et un pas du parcours dans la table à cartes. Suivre une **référence**, c'est un
détour : la définition s'ouvre, dans la fiche de la vue principale, ou sur une carte posée sur
celle d'où l'on vient dans la table à cartes ; on en revient à la ligne du nom, par le précédent
du navigateur ou par Échap. Le parcours automatique ne suit que les appels. La définition d'une
locale est dans le corps qui la déclare, le plus souvent le texte même : la lecture se porte alors
sur sa ligne, sans rien ouvrir ; depuis une classe déclarée dans ce corps, le corps s'ouvre.

Quatre choix en découlent :

Un objet
:   une variable, un paramètre ou un champ mène à sa définition, et non à la classe de son type.
    Son type est écrit dans sa définition, où il est un lien : la classe de l'objet est à un pas de
    plus. `gGlobal` mène à `extern global* gGlobal;`, puis à `global`.

Un typedef
:   a sa propre définition. `Tree` mène à `typedef CTree* Tree;`, puis à `CTree`. Aller droit à
    la classe obligerait à deviner dès que le typedef en nomme plusieurs : `typedef P<AudioType>
    Type;` nomme `P` et `AudioType`.

L'infrastructure
:   le nom d'une fonction de l'infrastructure est une référence : sa définition s'ouvre, sans que
    ce soit un pas. Le modèle est donc fermé par les noms : il contient la définition de toute
    entité nommée dans un texte qu'il contient.

Le clavier
:   Entrée suit le lien marqué. Maj+Entrée ouvre le choix parmi tous les liens de la ligne lue, de
    1 à 9 dans l'ordre du texte ; s'il n'y en a qu'un, il s'ouvre sans choix. Dans la table à
    cartes, ← et → marquent le lien précédent ou suivant dans l'ordre du texte, quelle que soit sa
    sorte, sauf les variables locales et les paramètres, qui ne mènent qu'à une ligne du même
    texte ; Maj+← et Maj+→ ne s'arrêtent qu'aux appels. Maj+↑ et Maj+↓, ou les flèches en haut et
    en bas de la carte, passent à ce que la carte appelante ouvre avant ou après, par un lien de même
    sorte, sans y revenir. Tout ce qu'un clic atteint hors du texte
    lu, les flèches et Entrée l'atteignent aussi.

Avant cette règle, la maquette de la table à cartes tirait ses liens de trois mécanismes séparés
(les appels, les références aux données dans les corps, les champs dans les déclarations de
classe), et chacun n'en couvrait qu'une partie. Sur le texte montré de `compile_scal.cpp`,
`compile_scal.hh` et `compile.hh`, le 18 décembre 2026, 3 820 noms sur 16 603 étaient des liens :

```tsv
le nom désigne	dans les corps	dont liens	dans les classes	dont liens
une fonction de la tranche (appel ou référence)	1679	1653	21	0
une fonction de l'infrastructure, ou hors de la tranche	1687	18	23	0
la déclaration d'une méthode	74	0	166	0
un champ	1456	1397	208	129
une variable globale	171	171	0	0
une classe	470	452	98	0
un typedef d'une classe (Tree → CTree)	748	0	249	0
une énumération ou l'une de ses constantes	328	0	6	0
une variable locale ou un paramètre	8986	0	177	0
un typedef d'autre chose, ou une autre déclaration	50	0	6	0
```

Elle suit maintenant la règle. Le modèle de la tranche de `compileOCPP`, fermé par les noms,
tient 7 354 fonctions (3 100 de la tranche, 2 893 hors de la tranche, 1 361 de
l'infrastructure), 605 classes, 88 typedefs, 56 énumérations et leurs 831 constantes nommées, 155
variables globales, 355 macros et 280 méthodes déclarées sans corps. Ses 126 801 lignes, prises
dans 413 fichiers et écrites une fois, portent 226 999 noms, qui mènent tous à leur définition. Il
pèse 11,2 Mo (2,2 Mo compressé) et se charge en entier. Le juge de la systématicité (voir « Les
juges de l'outil ») les compte ainsi, le 18 décembre 2026 :

```tsv
le nom désigne	noms jugés	liens justes	non jugeables
une fonction	41765	41765	2
la déclaration d'une méthode sans corps	1209	1209	0
un champ	30386	30386	45
une variable globale	3218	3218	0
une classe	19379	19379	1
un typedef	9866	9866	4
une énumération	1485	1485	0
une constante d'énumération	5249	5249	0
une macro	3398	3398	0
une variable locale ou un paramètre	110850	110850	142
```

Le modèle du compilateur entier, depuis `main`, n'est guère plus grand. Mesuré le 18 décembre
2026 sur faust `06377ae`, construit avec les dorsaux de la configuration `regular` (tous sauf FIR,
interpreter, LLVM et template) :

```tsv
mesure	depuis compileOCPP	depuis main
fonctions du modèle	7354	7979
dont atteintes depuis l'entrée	3100	4494
hors de la tranche, et de l'infrastructure	2893 et 1361	2067 et 1418
classes, champs	605 et 2220	647 et 2371
lignes, fichiers	126801 et 413	139740 et 468
noms	226999	251338
taille	11,2 Mo	12,4 Mo
compressé (gzip)	2,2 Mo	2,5 Mo
page prête dans Chromium	0,6 à 0,9 s	0,7 à 0,8 s
tas JavaScript, page prête	21 Mo	21 Mo
écart du juge des liens	0 sur 226805 noms	0 sur 251132 noms
échecs du juge de la maquette	0	0
```

Les 1 242 fonctions indexées qui n'y sont pas sont celles qu'aucun texte du modèle ne nomme :
l'interface de bibliothèque `box_signal_api.cpp` (457), que le compilateur n'appelle pas, et du
code mort ailleurs (11 434 lignes en tout). Le modèle depuis `main` contient tout celui de
`compileOCPP`. Le chargement à la demande n'est donc pas nécessaire : la page charge le modèle
entier en moins d'une seconde. Le juge de la maquette, `tests/pile.js`, passe sur les deux pages :
il ne suppose rien de la fonction d'entrée, et chacun de ses scénarios part de la première carte,
trouvée depuis l'entrée, qui a ce qu'il demande.

## Où l'on entre

- Là où l'on s'était arrêté, comme à la sauvegarde d'un jeu : le navigateur garde la position.
- Au premier changement, s'il y en a depuis la dernière visite : la page le dit à l'ouverture,
  et N y mène.
- Par un lien. La position est écrite dans l'adresse de la page, comme le chemin des
  identifiants de pas depuis la racine, et non comme un numéro de ligne. Une note peut ainsi
  désigner un pas, et le lien survit aux modifications qui ne retirent pas ce pas. Si le pas
  n'existe plus dans la version affichée, la page s'ouvre sur son plus proche ancêtre et le dit.
- Par la recherche.

Une carte, dans un coin, montre le déroulé entier en petit, avec la position courante et les
marqueurs. C'est la carte d'un jeu : elle dit où l'on est dans tout le compilateur.

## Les touches

```tsv
geste	clavier	manette	effet
avancer	→	croix ou levier à droite	le pas suivant du rang
reculer	←	croix ou levier à gauche	le pas précédent du rang
descendre	↓	croix ou levier en bas	dans le pas courant ; au fond, ses lignes
remonter	↑	croix ou levier en haut	au pas qui le contient
voir les lignes	Entrée	bouton A	ouvre les lignes du pas courant, à tout niveau
aller à une définition	Maj+Entrée	—	le choix parmi les liens de la ligne lue (1 à 9) ; un seul lien s'ouvre sans choix
précédent et suivant du parcours	ceux du navigateur : Alt+← et Alt+→, ou ⌘[ et ⌘] sur Mac	boutons B et Y	défont ou refont le dernier déplacement, saut compris
marqueur suivant et précédent	N et Maj+N	gâchettes droite et gauche	le prochain changement, pourquoi manquant ou pas non exécuté
chercher	/	—	un nom ou un mot d'un pourquoi
marquer « il manque un commentaire »	C	bouton X	marque le pas courant, avec une note si l'on veut
la liste à commenter	L	—	ouvre la liste, d'où on l'exporte
```

Les mêmes touches font toujours la même chose, quel que soit le panneau. Le plan et la carte
suivent le déplacement. Quand la recherche est ouverte, les flèches lui appartiennent.

# Les commentaires à écrire

*Cette boucle est remplacée, sur la table à cartes, par les annotations du lecteur :
[RELIRE-LE-CODE](RELIRE-LE-CODE.md).*

L'outil web n'utilise pas d'IA. Il montre ce qui manque, et les commentaires s'écrivent ailleurs :
dans une session de Claude Code ou de VS Code, sur le dépôt du compilateur. Une liste fait le
lien entre les deux. L'outil reste donc utilisable seul, sans session et sans IA.

```mermaid
flowchart LR
  N["l'outil web"] -- "marquer" --> L["la liste"]
  L -- "exporter" --> S["la session"]
  S -- "commit" --> E["l'extraction"]
  E -- "à relire" --> N
```

## Marquer en naviguant

Pendant la navigation, une touche (C) marque le pas courant : « il manque un commentaire ». On
peut y joindre une note : ce qu'on n'a pas compris, la question à laquelle le commentaire doit
répondre. La marque vaut aussi pour un commentaire présent mais insuffisant. Les marques sont
gardées par le navigateur et attachées aux identifiants des pas ; il n'y a pas de serveur.

## La liste

Un panneau rassemble ce qui est à commenter : les pas marqués à la main et, si on le veut, les
pourquoi manquants ou à revoir que l'outil a trouvés seul. La liste suit l'ordre du déroulé ; la
session lira donc le code dans l'ordre où le compilateur l'exécute. Un bouton l'exporte dans un
fichier Markdown, lisible par un humain comme par une session :

```text
# À commenter — faust <commit>, liste du 18 décembre 2026

## 1. simplifyToNormalFormAux — manquant
- emplacement : normalize/normalform.cpp:486, à <commit>
- identifiant : <USR de la fonction>
- chemin : compilation › compilation ocpp › forme normale
- commentaire actuel : aucun

## 2. compileMultiSignalAux, bloc « graphe et arêtes souples » — demandé
- emplacement : generator/compile_scal.cpp:5023-5082, à <commit>
- identifiant : <USR de la fonction>, pas 4
- chemin : compilation › compilation ocpp › émission
- commentaire actuel : (son texte)
- note : pourquoi les lecteurs passent-ils avant l'écrivain ?
```

Chaque élément désigne le pas par son identifiant et par son chemin dans le déroulé. Le numéro
de ligne n'est qu'un repère dans la version nommée. La liste reste donc utilisable si le code a
bougé entre-temps.

## La session

La session reçoit le fichier comme une donnée. Ses consignes sont celles du dépôt du
compilateur, qui disent comment on commente : le pourquoi d'abord, puis le comment quand la suite
des pas ne suffit pas ; en anglais ; la contrainte et non l'histoire ; aucun nom de personne.
Pour chaque élément, elle lit la fonction, ses appelants et ce qu'elle appelle, puis écrit le
commentaire. Elle ne change rien d'autre.

Quand la session ne sait pas dire à quoi sert un pas, elle l'écrit dans son rapport au lieu
d'inventer un commentaire. C'est souvent là qu'est un défaut.

Un juge le vérifie mécaniquement. Avant et après la session, les fichiers touchés ont les mêmes
lexèmes une fois les commentaires retirés, à l'espacement près ; par exemple en comparant les
sorties de `gcc -fpreprocessed -dD -E` (clang 18 n'a pas cette option), qui retire les commentaires sans développer les
macros. Un commit qui change un lexème n'est pas un commit de commentaires.

## La relecture

À la version suivante, l'extraction voit les nouveaux commentaires. Ils sont marqués « nouveau,
à relire », et le marqueur suivant (N, filtre « à relire ») les parcourt. On les lit là où ils
servent, en naviguant : un commentaire se juge à ce qu'il fait comprendre du pas. S'il ne suffit
pas, on marque le pas à nouveau, avec une note, et il entre dans la liste suivante. Une marque
disparaît quand on a relu le nouveau commentaire et qu'on l'accepte.

# Ce qui existe ailleurs

```tsv
outil ou idée	ce qu'il montre	ce qui manque ici
Doxygen et Graphviz	le graphe des appels et des appelants de chaque fonction, tiré du texte	l'ordre des appels, l'exécution, les appels indirects résolus, la comparaison de versions
les graphes de flammes (Brendan Gregg)	les piles d'appels échantillonnées, de largeur proportionnelle au temps	l'ordre des pas (les piles sont triées par nom), le code non exécuté, le pourquoi
Sourcetrail	un explorateur interactif des symboles d'un code C++, sur l'index de clang ; arrêté par ses auteurs en 2021	l'exécution, l'ordre des traitements, la comparaison de versions
les débogueurs	avancer pas à pas dans une exécution : entrer dans un appel, passer par-dessus, en sortir	ils suivent une exécution particulière, pas la structure ; ni vue d'ensemble, ni pourquoi
le navigateur de code de Woboq (aujourd'hui chez KDAB)	des pages HTML statiques d'un code C++, produites avec clang, où chaque nom est un lien vers sa définition	l'ordre des traitements, l'exécution, le pourquoi en regard du comment
la programmation lettrée (Knuth, 1984)	le programme écrit comme un texte, le pourquoi à côté du comment	elle demande d'écrire le programme sous cette forme ; ici le code existe, et le déroulé est extrait
```

L'outil ne fait rien que ces outils ne sachent faire séparément. Ce qu'il ajoute est la réunion :
l'ordre des traitements, emboîté jusqu'aux lignes, le texte et l'exécution rejoints par les sites
d'appel, le pourquoi écrit à côté du comment mesuré, l'écart depuis la dernière visite, et une façon
de se déplacer dans tout cela.

# Les juges de l'outil

Un outil qui montre le compilateur à quelqu'un qui ne lit pas le code doit lui-même être jugé.
Une carte fausse serait pire que pas de carte. Six juges, dans l'esprit de
[LA-CONFIANCE.md](https://github.com/orlarey/faust-migration/blob/main/LA-CONFIANCE.md) :

La fermeture
:   toute fonction exécutée est une fonction connue du texte, et tout site d'appel exécuté
    correspond à un pas du texte. Ce qui ne correspond pas est compté et montré ; un écart non
    expliqué est un défaut de l'extraction.

La neutralité
:   le compilateur instrumenté produit, sur tout le corpus, le même texte C++ que le compilateur
    ordinaire, au caractère près.

L'accord avec `-time`
:   le déroulé exécuté, réduit aux phases marquées, redonne l'arbre que `-time` imprime : mêmes
    nœuds, même ordre.

Le détecteur étalonné
:   entre deux versions, on plante des changements connus : un appel ajouté dans une phase, une
    fonction renommée, un corps modifié, un commentaire laissé en arrière. La vue « depuis ma
    dernière visite » doit montrer exactement ces changements, et rien d'autre.

La stabilité
:   deux extractions de la même version donnent le même modèle, aux temps près.

La systématicité des liens
:   dans tout texte du modèle, chaque nom que libclang résout en une entité est un lien vers sa
    définition, de la sorte que disent les règles (Appel) et (Référence), et aucun autre nom n'est
    un lien. Le juge, `tests/liens.py`, relit le texte autrement que l'extraction : l'extraction
    parcourt l'arbre de libclang, le juge prend chaque identificateur du texte avec le curseur que
    `clang_annotateTokens` lui donne, et ne le juge que si ce curseur est sur l'identificateur
    même. Un nom manquant, en trop ou faux compte dans l'écart, qui doit être nul. Avant la règle,
    il était de 12 783 noms sur 16 603 ; le 18 décembre 2026, sur la tranche de `compileOCPP`, il
    est nul pour les 226 805 noms jugés de 413 fichiers ; 194 liens ne sont pas jugeables, clang
    ne donnant à leur lexème que l'expression ou la déclaration qui l'entoure (voir « Les noms et
    leurs définitions »).

# Le plan

Les étapes vont de la moins chère à la plus longue. Chacune donne déjà une vue utile.

1. **Le haut du déroulé, avec ce qui existe.** Lire la sortie de `-time` sur le corpus, à la tête
   de la branche, et en faire la première page : les phases dans l'ordre, leurs temps, et la part
   du temps qu'aucun marqueur ne nomme. Aucun changement du compilateur. On peut déjà y essayer
   la navigation, sur l'arbre des phases.
2. **Le texte.** L'extraction par libclang : les fonctions, leurs commentaires, les appels de
   chaque corps dans l'ordre, avec leurs conditions. Le déroulé du texte depuis le point d'entrée
   du compilateur, et la fiche de chaque pas, lignes comprises.
3. **L'exécution.** Le compilateur instrumenté, le corpus, le déroulé exécuté, rejoint au texte.
   Les juges de fermeture, de neutralité et d'accord avec `-time`. Le coût de l'instrumentation
   est à mesurer ici, et décide de ce qu'on exclut.
4. **Depuis ma dernière visite.** Les identifiants stables, la comparaison de deux versions, la
   marque « vu ». Le juge du détecteur étalonné.
5. **Les commentaires.** Le marquage en naviguant, la liste exportée, la consigne de commentaire
   dans le dépôt du compilateur, le juge des lexèmes, la relecture ; la forme des commentaires de
   pas ; une règle pour les sessions : un nouveau traitement arrive avec son pourquoi, et une
   longue fonction avec ses commentaires de pas.
6. **Les options**, puis **un programme à travers le déroulé**.

# Ce qui reste ouvert

- La navigation : la largeur des pas par défaut, égale ou proportionnelle au temps ; ce qu'on
  voit des ancêtres et des voisins lointains ; l'affectation des boutons de la manette.
- Les dorsaux absents de la construction indexée (FIR, interpreter, LLVM, template) : les indexer
  demande leur configuration, et LLVM ses en-têtes.
- Ce qui compte comme infrastructure : tlib, interval, la bibliothèque standard, sans doute ;
  les utilitaires d'impression et les tables de propriétés, à décider. La liste doit être
  explicite et versionnée.
- La forme des commentaires de pas dans une longue fonction, et la longueur à partir de laquelle
  ils sont exigés.
- Les marqueurs de `-time` : leur donner un identifiant séparé du nom affiché, et sortir les
  données du nom ; ou les laisser au chronométrage et ne s'appuyer que sur l'instrumentation.
- La machine de référence de l'extraction (le Mac ou rizen) et le compilateur C++ qui construit
  le compilateur instrumenté.
- Le format exact de la liste exportée, et l'endroit de la consigne de commentaire dans le dépôt
  du compilateur (CLAUDE.md ou AGENTS.md).

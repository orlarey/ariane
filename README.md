# Ariane

Voir ce que fait un compilateur sans en lire toutes les lignes. Ariane montre, dans un
navigateur web, la suite des traitements du compilateur Faust. Chaque traitement se déroule à son
tour en ses propres traitements, jusqu'aux fonctions et à leurs lignes. À chaque niveau, l'outil
dit à quoi sert le traitement et comment il est fait. On s'y déplace comme dans un jeu, aux
flèches du clavier ou à la manette.

L'outil web n'utilise pas d'IA. Il ne demande ni serveur ni étape de construction : une page
statique lit un modèle produit par l'extraction.

## Spécifications

Elles sont dans [`specification/`](specification/), au format markpage.

| Spécification | Objet |
| :--- | :--- |
| [VOIR-CE-QUE-FAIT-LE-COMPILATEUR.md](specification/VOIR-CE-QUE-FAIT-LE-COMPILATEUR.md) | la spécification v0 : le déroulé, pourquoi et comment, les sources des faits, les vues, la navigation, les commentaires à écrire, les juges, le plan |
| [L-APPLICATION-WEB.md](specification/L-APPLICATION-WEB.md) | la spécification v0, pour discussion : Ariane à une adresse, pour explorer un projet C++, TypeScript ou JavaScript pris sur GitHub ou sur le disque ; les liens, la comparaison de deux versions, la sûreté, le plan |

## État

**Étape 2 du plan : le texte.** L'extraction lit le code source du compilateur avec libclang :
les fonctions, le commentaire qui les précède, et les appels de chaque corps dans l'ordre du
texte, avec les conditions qui les gardent (`if`, boucles, `switch`, `?:`). Le déroulé part de
`main` et suit les appels, les fonctions passées comme valeur (la compilation tourne dans un
thread, lancé par pointeur de fonction) et les appels virtuels (vers chacune des méthodes qui
redéfinissent la méthode appelée). Les phases de `-time` (`startTiming`, `endTiming`)
regroupent les pas d'un corps. Une fonction déjà sur le chemin n'est pas redéroulée : c'est une
récursion. L'arbre du texte est trop large pour être écrit d'avance ; la page le construit à la
demande.

Sur faust `master-dev-efficiency` 06377ae (16 décembre 2026), avec les backends de
`build/backends/regular.cmake` : 261 unités de compilation, 9 221 fonctions indexées, dont
4 494 atteintes depuis `main` hors infrastructure ; 1 455 d'entre elles (32 %) ont un pourquoi.

La fiche de chaque pas donne son pourquoi (le commentaire, ou « manquant »), son comment (la
suite de ses pas, chacun avec la première phrase de son pourquoi), l'appel qui y mène et ses
conditions, et ses lignes, où le nom de chaque fonction appelée mène au pas correspondant. C
marque « il manque un commentaire », avec une note ; L ouvre la liste, qu'on exporte en Markdown
pour une session de Claude Code ou de VS Code.

**Une maquette : la table à cartes.** Sur le compilateur ocpp (entrée `compileOCPP`), un parcours
simulé du texte, pas à pas comme dans un débogueur : chaque fonction ouverte est une carte, posée
sur celle d'où on l'a ouverte ; plusieurs chemins restent ouverts à la fois, un liseré vert marque
celui de la carte au front, tout ce qui concerne une carte est sur la carte, et le parcours entier
se dessine dans le temps. Les données aussi sont des cartes : un champ, `gGlobal` ou une classe
nommés dans une fonction ouvrent la carte de leur classe, qui dit, pour chaque champ, les
fonctions de la tranche qui l'écrivent et celles qui le lisent. Voir [`maquettes/`](maquettes/).

**Le lecteur C++ de la page.** Première pièce de l'[application web](specification/L-APPLICATION-WEB.md) :
clang 18, compilé en WebAssembly avec les règles de l'extraction. Il lit un projet C ou C++ dans le
navigateur, sans CMake ni serveur : la page devine les commandes de compilation d'après les
fichiers. Il donne, unité par unité, exactement les faits de l'extraction en Python. Le compilateur
Faust entier est lu en deux minutes et demie sur quatre cœurs. Il n'est pas encore branché sur une
interface.

**Étape 1 : le haut du déroulé, tiré de la sortie de `faust -time`.** La page montre l'arbre des
phases marquées, leurs temps sur un corpus, et la part du temps qu'aucun marqueur ne nomme.
`examples/campagne-20260927-ocpp.json` est le modèle de la campagne de temps de compilation du
27 septembre 2026 (faust dd7873809, `-lang ocpp -double`, 368 programmes, Mac M1). La mesure est à
refaire sur la tête de la branche.

## Usage : le code

Il faut libclang 18 et ses liaisons Python (`pip install clang==18.1.8`) ; `ARIANE_LIBCLANG` et
`ARIANE_CLANG_RESOURCE` désignent la bibliothèque et ses en-têtes s'ils ne sont pas aux places de
llvm 18 sous Linux. Écrire d'abord la liste des commandes de compilation de faust, sans rien
construire :

```bash
cmake -S FAUST/build -B /tmp/faust-cc -C FAUST/build/backends/regular.cmake -C extract/faust-targets.cmake -DCMAKE_EXPORT_COMPILE_COMMANDS=ON -DCMAKE_CXX_COMPILER=clang++ -DCMAKE_C_COMPILER=clang
```

Indexer le code (un peu plus de trois minutes sur quatre cœurs), puis construire le modèle et la
page :

```bash
python3 extract/codeindex.py --compile-commands /tmp/faust-cc/compile_commands.json --root FAUST --jobs 4 --out index.json
```

```bash
python3 extract/codemodel.py --index index.json --root FAUST --link https://github.com/grame-cncm/faust/blob/COMMIT/ --describe "faust BRANCHE COMMIT" --out code.json --html ariane-code.html
```

L'index (`ariane-code/2`) garde, pour chaque fonction du projet, ses appels dans l'ordre du texte,
leurs gardes et son commentaire (avec l'endroit où il est écrit) ; pour chaque classe, sa place, son commentaire, ses bases, ses
champs (nom, type tel qu'il est écrit, ligne) et ses méthodes ; les variables globales (`gGlobal`),
les typedefs, les énumérations et leurs constantes, les macros ; et, pour chaque fichier du projet,
tous les noms que libclang résout en une déclaration du projet, avec ce qu'ils désignent, marqués
écrits quand le texte les affecte (`=`, affectation composée, `++`, `--`). Rien n'y est déduit. Le
modèle (`ariane-model/3`) prend le commentaire de la définition, lu dans le source, puis celui d'une
autre déclaration, que libclang peut donner à sa place, avec son fichier et sa ligne, quand chacun
dit quelque chose que l'autre ne dit pas ; d'un commentaire, il ne garde que le dernier bloc qui a du
texte. Il garde de l'index la tranche, fermée par les noms : les fonctions atteintes depuis l'entrée,
puis le texte de la définition de tout ce qu'un texte gardé nomme (fonctions hors
de la tranche ou de l'infrastructure, classes et leurs bases, typedefs, énumérations, variables
globales, macros), les lignes de chaque fichier écrites une fois, et pour chaque champ les fonctions
de la tranche qui l'écrivent et celles qui le lisent. Le juge `tests/liens.py` vérifie
que chaque nom de ces textes mène bien à sa définition :

```bash
python3 tests/liens.py --model code.json --compile-commands /tmp/faust-cc/compile_commands.json --root FAUST --jobs 4
```

`--link` fait des emplacements des liens vers les lignes sur GitHub. `--entry` choisit une autre
fonction de départ que `main`. `extract/infrastructure.txt` dit ce qui n'est pas un pas : les
arbres et listes de `tlib`, les intervalles, les graphes, les erreurs, les utilitaires, les
constructeurs et prédicats de signaux et de boîtes, les utilitaires de texte des générateurs.
Un appel à l'infrastructure reste visible dans les lignes. La liste est provisoire.

## Usage : le lecteur de la page

Il est dans `web/cxx/`, prêt à servir. Dans Node, il fait d'un dossier de sources l'index que lit
`codemodel.py`, sans libclang et sans commandes de compilation (`--define` coche une option du projet) :

```bash
node reader/read.mjs FAUST --project compiler/ --define OCPP_BUILD --out index.json
```

`--keep DOSSIER` garde les réponses : à la lecture suivante, de ce commit ou d'un autre, seules les
unités que quelque chose a touchées sont relues.

Le reconstruire demande CMake, Ninja, les paquets `llvm-18` et `clang-18`, un dossier de travail de
3 Go et près d'une heure la première fois ; ensuite, quand seul `reader.cpp` a changé, moins d'une
minute :

```bash
reader/build.sh /tmp/ariane-reader
```

```bash
reader/build.sh /tmp/ariane-reader link
```

## Usage : les phases

Produire la sortie de `-time` d'une compilation (faust l'écrit sur la sortie d'erreur) :

```bash
faust -lang ocpp -double -time prog.dsp -o /dev/null 2> prog.time
```

Construire le modèle et la page autonome à partir d'un ou plusieurs de ces fichiers :

```bash
python3 extract/timetree.py --stderr *.time --describe "faust <version>, -lang ocpp -double" --out model.json --html ariane.html
```

Ou à partir d'une campagne de `temps-compilation/compile-time.py` (dépôt faust-migration) :

```bash
python3 extract/timetree.py --raw raw-faust-prog.tsv.gz --tag ocpp --out model.json --html ariane.html
```

Ouvrir la page dans un navigateur. `web/index.html` peut aussi lire un modèle par
`?model=model.json` quand elle est servie en HTTP, ou par un fichier déposé sur la page.

## Les touches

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

## Organisation

```text
specification/   les spécifications (markpage)
extract/         l'extraction : timetree.py lit faust -time (étape 1) ;
                 codeindex.py indexe le code avec libclang, codemodel.py en tire le modèle (étape 2) ;
                 infrastructure.txt, faust-targets.cmake
reader/          le lecteur C++ de la page : reader.cpp (les règles), build.sh, headers.py, read.mjs (dans Node)
web/             la page statique : index.html, ariane.css, ariane.js
web/cxx/         le lecteur construit, les en-têtes de Linux, et ce qui les fait lire un projet :
                 commands.js, read.js, worker.js, unit.js, merge.js ; PROVENANCE.md
maquettes/       des manières de voir essayées sur un bout du compilateur : pile/ (la table à cartes)
examples/        des modèles d'exemple
tests/           les juges : test_timetree.py, test_codemodel.py, test_codeindex.py (l'extraction),
                 liens.py (la systématicité des liens), navigation.js (la navigation),
                 pile.js (la maquette de la pile) ; pour le lecteur de la page, test_reader.py et
                 commands.mjs (petits projets), reader.py (les mêmes faits que codeindex.py),
                 guessed.py (les commandes devinées), reader.js (dans Chromium)
```

## Tests

```bash
python3 -m unittest discover -s tests
```

```bash
node tests/navigation.js ariane-code.html
```

Le lecteur de la page a trois juges de plus, sur un vrai projet. Le premier compare ses faits à ceux de
`codeindex.py`, unité par unité ; le deuxième lit le projet dans Chromium, sous la politique de
contenu de l'application ; le troisième compare cet index à celui des vraies commandes :

```bash
python3 tests/reader.py --reader "node reader/read.mjs --request" --compile-commands /tmp/faust-cc/compile_commands.json --root FAUST --every 13
```

```bash
node tests/reader.js FAUST --project compiler/ --out page.json
```

```bash
python3 tests/guessed.py page.json index.json
```

`test_codeindex.py` demande libclang ; il est sauté sans lui. `navigation.js` demande Playwright
et un Chromium. Il vérifie que chaque flèche est défaite par la flèche opposée, et que
l'historique du navigateur défait un saut.

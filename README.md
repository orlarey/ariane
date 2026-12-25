# Ariane

Explorer le code d'un projet C, C++, TypeScript ou JavaScript sans en lire toutes les lignes. Ariane montre, dans un
navigateur web, la suite des traitements d'un programme : chaque fonction est une carte, chaque appel
en ouvre une autre, posée sur la première, et tout nom mène à sa définition. Ariane est née pour le
compilateur Faust ; elle ouvre n'importe quel projet de ces langages, pris sur GitHub ou sur le disque.

L'outil web n'utilise pas d'IA, et n'a ni serveur ni étape de construction. Le code est lu par clang
ou par l'analyseur de TypeScript, dans la page elle-même. Rien n'est envoyé nulle part.

**L'application est en ligne : <https://orlarey.github.io/ariane/>.**

## Spécifications

Elles sont dans [`specification/`](specification/), au format markpage.

| Spécification | Objet |
| :--- | :--- |
| [VOIR-CE-QUE-FAIT-LE-COMPILATEUR.md](specification/VOIR-CE-QUE-FAIT-LE-COMPILATEUR.md) | la spécification v0 : le déroulé, pourquoi et comment, les sources des faits, les vues, la navigation, les commentaires à écrire, les juges, le plan |
| [L-APPLICATION-WEB.md](specification/L-APPLICATION-WEB.md) | la spécification v0 de l'application : Ariane à une adresse, pour explorer un projet C++, TypeScript ou JavaScript pris sur GitHub ou sur le disque ; les liens, la comparaison de deux versions, la sûreté, le plan |
| [RELIRE-LE-CODE.md](specification/RELIRE-LE-CODE.md) | la spécification v0 : annoter le code en le lisant et faire l'aller-retour avec une session, tirer au sort des points de contrôle et en faire le bilan |

## État

**Le texte.** L'extraction en Python, qui sert de juge au lecteur de la page et d'outil en ligne de
commande, lit le code source du compilateur avec libclang :
les fonctions, le commentaire qui les précède, et les appels de chaque corps dans l'ordre du
texte, avec les conditions qui les gardent (`if`, boucles, `switch`, `?:`). Le déroulé part de
`main` et suit les appels, les fonctions passées comme valeur (la compilation tourne dans un
thread, lancé par pointeur de fonction) et les appels virtuels (vers chacune des méthodes qui
redéfinissent la méthode appelée). Les phases de `-time` (`startTiming`, `endTiming`)
regroupent les pas d'un corps. Une fonction déjà sur le chemin n'est pas redéroulée : c'est une
récursion.

Sur faust `master-dev-efficiency` 06377ae (16 décembre 2026), avec les backends de
`build/backends/regular.cmake` : 261 unités de compilation, 9 221 fonctions indexées, dont
4 494 atteintes depuis `main` hors infrastructure ; 1 455 d'entre elles (32 %) ont un pourquoi.

**L'application** (`web/`). Une page vide ouvre un dépôt de GitHub, un dossier du disque ou un modèle.
Le projet est lu par clang 18, compilé en WebAssembly avec les règles de l'extraction ; la page devine
les commandes de compilation d'après les fichiers, sans CMake, et montre en gris ce que la compilation n'a pas gardé. La première carte s'ouvre après quelques
secondes, sans attendre la fin. L'adresse dit le projet, le commit, les réglages et la pile de cartes :
la copier, c'est partager ce qu'on regarde. Ce qui a été lu est gardé par le navigateur ; un autre commit
ne fait relire que ce qui a changé. Le compilateur Faust entier : première carte en 8 s, tout est lu en
2 min 32 s sur quatre cœurs, rouvert en 0,3 s.

Un projet TypeScript ou JavaScript est lu par l'analyseur de TypeScript 6.0.3, copié dans `web/vendor/`, sans installer ses
bibliothèques. On part d'une de ses pages, ou d'un module qu'aucun autre ne charge ; un module est une carte, où ce qu'il déclare est replié.
markpage (45 000 lignes) s'ouvre en 4 s, sans compter le réseau. Voir [`web/`](web/) pour s'en servir, et la
[spécification](specification/L-APPLICATION-WEB.md).

En lisant, on annote : C et un chiffre disent qu'un commentaire n'est pas clair, que le code ne l'est pas, que
les deux se contredisent, qu'on a compris ou non. Dans une version suivante, chaque annotation dont le texte a
changé est à revoir. Les demandes partent en quatre lots, chacun avec sa consigne, et reviennent avec les réponses
d'une session, à relire. T tire des fonctions au sort parmi toutes celles
que le programme atteint, les fait lire l'une après l'autre, et dit ce que cette lecture permet d'affirmer des autres.
Voir la [spécification](specification/RELIRE-LE-CODE.md).

L'application a été essayée dans Chromium, dans Firefox et dans WebKitGTK, le moteur de Safari pour Linux ; pas dans
Safari lui-même. `reader/ready.mjs` prépare d'avance le modèle de Faust, qui s'ouvre alors en une seconde, et une action GitHub
passe les juges, refait ce modèle chaque nuit et publie le site, en ligne depuis le 24 décembre 2026.

**Les phases, tirées de la sortie de `faust -time`** (`maquettes/deroule/`, l'ancienne page). Elle montre l'arbre des
phases marquées, leurs temps sur un corpus, et la part du temps qu'aucun marqueur ne nomme.
`examples/campagne-20260927-ocpp.json` est le modèle de la campagne de temps de compilation du
27 septembre 2026 (faust dd7873809, `-lang ocpp -double`, 368 programmes, Mac M1). La mesure est à
refaire sur la tête de la branche.

## Usage : l'application

Elle est à l'adresse <https://orlarey.github.io/ariane/>. Pour l'essayer depuis une copie du dépôt :

```bash
python3 -m http.server -d web 8000
```

Puis ouvrir `http://localhost:8000/`. Un lien peut être écrit à la main :
`http://localhost:8000/?repo=ninja-build/ninja&ref=v1.12.1`.

## Usage : l'extraction en ligne de commande

Il faut libclang 18 et ses liaisons Python (`pip install clang==18.1.8`) ; `ARIANE_LIBCLANG` et
`ARIANE_CLANG_RESOURCE` désignent la bibliothèque et ses en-têtes s'ils ne sont pas aux places de
llvm 18 sous Linux. Écrire d'abord la liste des commandes de compilation de faust, sans rien
construire :

```bash
cmake -S FAUST/build -B /tmp/faust-cc -C FAUST/build/backends/regular.cmake -C extract/faust-targets.cmake -DCMAKE_EXPORT_COMPILE_COMMANDS=ON -DCMAKE_CXX_COMPILER=clang++ -DCMAKE_C_COMPILER=clang
```

Indexer le code (un peu plus de trois minutes sur quatre cœurs), puis construire le modèle et une page
autonome, qui s'ouvre sans serveur avec ce modèle dedans :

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
Un appel à l'infrastructure reste visible dans les lignes. La liste est provisoire. `--page maquettes/deroule/index.html` fait l'ancienne page au lieu de la table.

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

Ou à partir du fichier `raw.tsv` d'une campagne de mesure (une ligne par phase, par programme et par tour) :

```bash
python3 extract/timetree.py --raw raw-faust-prog.tsv.gz --tag ocpp --out model.json --html ariane.html
```

Les touches de cette page sont dans [`maquettes/`](maquettes/).

## Organisation

```text
specification/   les spécifications (markpage)
extract/         l'extraction : timetree.py lit faust -time (étape 1) ;
                 codeindex.py indexe le code avec libclang, codemodel.py en tire le modèle (étape 2) ;
                 infrastructure.txt, faust-targets.cmake
reader/          le lecteur C++ de la page : reader.cpp (les règles), build.sh, headers.py, read.mjs (dans Node) ;
                 ready.mjs prépare d'avance les modèles de web/projets.json ; vendor.mjs copie l'analyseur de TypeScript
web/             l'application : index.html, ariane.css, table.js (la table à cartes), notes.js (les
                 annotations), draw.js (le tirage au sort), since.js (ce qui a changé), app.js et ses modules
                 (address, github, store, settings, language, project), projets.json, modeles/ ; README.md
web/cxx/         le lecteur construit, les en-têtes de Linux, et ce qui les fait lire un projet :
                 commands.js, start.js, read.js, worker.js, unit.js, merge.js, model.js ; PROVENANCE.md, licences/
web/ts/          le lecteur TypeScript et JavaScript : files.js (ce qui est lu), read.js (les règles), start.js (les départs)
web/vendor/      l'analyseur de TypeScript et ses descriptions des bibliothèques ; PROVENANCE.md, licences/
maquettes/       deroule/ : l'ancienne page, le déroulé en rangs et les phases de -time
examples/        des modèles d'exemple
tests/           les juges : test_timetree.py, test_codemodel.py, test_codeindex.py (l'extraction),
                 liens.py (la systématicité des liens) ; notes.js et prints.py (les annotations) ; draw.js et draw.py (le tirage au sort) ; since.js et since.py (la comparaison de deux versions, et de deux textes) ; app.js (l'application), pile.js (la table),
                 navigation.js (l'ancienne page) ; pour le lecteur de la page, test_reader.py et
                 commands.mjs (petits projets), reader.py (les mêmes faits que codeindex.py),
                 model.py (le même modèle que codemodel.py), guessed.py (les commandes devinées),
                 reader.js (dans un navigateur) ; pour TypeScript, ts.mjs (le petit projet projet-ts/, dont les faits
                 relus sont dans projet-ts.txt), liens-ts.mjs (les liens), couverture.mjs (la fermeture),
                 prints-ts.mjs (les empreintes), page-ts.mjs (la page autonome d'un projet) ; test_ready.py (les modèles préparés d'avance) ;
                 browser.js et webkit.js lancent les navigateurs ; ci.sh, ce qu'il faut à l'action GitHub
.github/         publier.yml : les juges, les modèles préparés d'avance, la publication
```

## Tests

```bash
python3 -m unittest discover -s tests
```

```bash
node tests/notes.js
```

```bash
node tests/draw.js
```

```bash
node tests/since.js
```

```bash
python3 tests/since.py ariane-code.json
```

```bash
python3 tests/draw.py ariane-code.json
```

```bash
node tests/app.js
```

```bash
node tests/pile.js ariane-code.html
```

`tests/app.js` joue GitHub lui-même et ferme le réseau ; ses parties se nomment, et peuvent être lancées en
même temps (`node tests/app.js links zoom`). Il sait aussi mesurer la lecture d'un vrai projet :

```bash
node tests/app.js reading FAUST grame-cncm/faust master-dev-efficiency
```

Les juges qui demandent un navigateur passent dans celui que nomme `BROWSER` : `chromium`, `firefox` ou `webkit` (voir
[`web/`](web/README.md)).

`tests/pile.js` a de même des parties (`SCENES=search`, `beside`, `notes`, `draw`, `table`, `names`, `keys` ; `others` pour les trois
dernières ; `SCENES=0` pour les seuls parcours au hasard). À la fin, il dit ce que le projet n'avait pas de quoi juger ; `ALL=1` en fait un échec.

Les empreintes des annotations sont comparées à celles d'un programme écrit à part, sur tous les textes d'un
modèle, et à ce qu'il en reste quand gcc en a ôté les commentaires :

```bash
python3 tests/prints.py code.json
```

Le lecteur de la page a quatre juges de plus, sur un vrai projet. Le premier compare ses faits à ceux de
`codeindex.py`, unité par unité ; le deuxième lit le projet dans un navigateur, sous la politique de
contenu de l'application ; le troisième compare cet index à celui des vraies commandes ; le quatrième compare
le modèle calculé dans la page à celui de `codemodel.py` :

```bash
python3 tests/reader.py --reader "node reader/read.mjs --request" --compile-commands /tmp/faust-cc/compile_commands.json --root FAUST --every 13
```

```bash
node tests/reader.js FAUST --project compiler/ --out page.json
```

```bash
python3 tests/guessed.py page.json index.json
```

```bash
python3 tests/model.py --index index.json --root FAUST
```

Le lecteur TypeScript a les siens. Le petit projet, puis, sur un vrai projet : ses liens comparés à ceux du service de langage des
éditeurs ; la page autonome et ses empreintes, que `tests/pile.js` juge ensuite ; et, pour une application qui s'exécute sans
construction, la fermeture, d'après les fonctions que Chromium a exécutées :

```bash
node tests/ts.mjs
```

```bash
node tests/liens-ts.mjs PROJET
```

```bash
node tests/page-ts.mjs PROJET modele.json page.html
```

```bash
node tests/prints-ts.mjs PROJET modele.json page.html
```

```bash
node tests/couverture.mjs FAUSTCODE webapp/index.html
```

```bash
node reader/vendor.mjs --check
```

Préparer d'avance les modèles de `web/projets.json`, comme l'action GitHub (avec `--links`, le juge des liens est obligatoire) :

```bash
node reader/ready.mjs --out web/modeles --links
```

`test_codeindex.py` demande libclang ; il est sauté sans lui. Les juges en JavaScript demandent Playwright
et un navigateur. `navigation.js` juge l'ancienne page : il vérifie que chaque flèche est défaite par la flèche opposée, et que
l'historique du navigateur défait un saut.

## Licence

Ariane est un logiciel libre, sous licence [AGPL 3 ou suivante](LICENSE) : qui en distribue une version modifiée, ou la met
en ligne, doit en publier le code source sous la même licence. Les fichiers fournis avec le lecteur C++ gardent la leur
([PROVENANCE.md](web/cxx/PROVENANCE.md)), l'analyseur de TypeScript aussi ([PROVENANCE.md](web/vendor/PROVENANCE.md)), et un modèle contient le texte d'un projet, qui garde la sienne.

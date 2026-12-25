# ariane — consignes pour les sessions

Ariane montre dans un navigateur web ce que fait un compilateur (d'abord le compilateur Faust),
du haut de ses phases jusqu'aux lignes de ses fonctions. La spécification de référence est dans
`specification/` ; un changement de comportement commence par elle.

## Ce que l'outil est, et n'est pas

- **L'outil web n'utilise pas d'IA** : aucun appel à un modèle, aucun résumé produit au moment de
  la lecture. Les pourquoi affichés sont les commentaires du code, et rien d'autre.
- **Ce qui est affiché est mesuré ou écrit dans le code.** Rien n'est inventé ni complété à la
  main : un fait sans source n'apparaît pas, et un manque est montré comme un manque.
- **Une page statique** : pas de serveur, pas d'étape de construction, pas de bibliothèque
  chargée d'ailleurs (pas de CDN). `web/` est l'application, servie telle quelle ;
  `extract/codemodel.py --html` en fait une page autonome, et `extract/timetree.py --html` fait de
  même de l'ancienne page (`maquettes/deroule/`).
- **Le texte d'un projet n'entre dans la page que par `textContent`**, jamais par `innerHTML`, et la page
  ne demande rien qu'à elle-même, `api.github.com` et `raw.githubusercontent.com` (la politique de contenu
  de `web/index.html`).
- **L'extraction** est en Python 3 : la bibliothèque standard pour lire `-time`, et libclang
  (llvm 18, `pip install clang==18.1.8`) pour lire le code. Rien n'est inféré au-delà de ce que
  clang résout ; ce qui compte comme infrastructure est une liste versionnée,
  `extract/infrastructure.txt`, que Yann décide.
- **Le lecteur C++ de la page** (`reader/`, `web/cxx/`) applique les mêmes règles que
  `extract/codeindex.py`. Une règle se change dans les deux à la fois, puis `reader/build.sh DOSSIER link`,
  et `tests/reader.py` ne doit trouver aucune différence. Le `.wasm` pèse 7,5 Mo dans l'historique à
  chaque version : ne le committer qu'une fois les juges passés. De même le modèle : `web/cxx/model.js`
  et `extract/codemodel.py` changent ensemble, et `tests/model.py` ne doit trouver aucune différence.
- **Le lecteur TypeScript et JavaScript** (`web/ts/`) donne un index de la même forme, que `web/cxx/model.js` lit aussi. Une règle qui
  change y change les faits du petit projet : `node tests/ts.mjs --write`, puis relire la différence dans `tests/projet-ts.txt`.
  `tests/liens-ts.mjs` doit donner un écart nul, et `tests/couverture.mjs` aucune fonction hors du modèle. L'analyseur
  (`web/vendor/`) n'est pas modifié : `node reader/vendor.mjs` le copie, `--check` le vérifie. Il pèse 2 Mo dans l'historique à chaque version.
- **Un modèle préparé d'avance est celui de la page** : ce qui décide de la lecture d'un projet est dans `web/settings.js`, `web/language.js`,
  `web/cxx/start.js` et `web/ts/start.js`, que `web/project.js` et `reader/ready.mjs` partagent. Aucun modèle n'entre dans l'historique
  (`web/modeles/` reste vide).
- **Ce qui change le résultat est dans l'adresse** (projet, commit, réglages, pile) ; ce qui appartient au
  lecteur (zoom, plein écran, annotations, autres piles) n'y est pas.
- Les identifiants de pas sont des chemins de clés, jamais des numéros de ligne.

## Le code

- Les commentaires du code sont en anglais, et ne nomment personne : ils portent la contrainte,
  pas l'histoire.
- Chaque fonction dit en tête à quoi elle sert, et comment quand ce n'est pas évident. C'est la
  règle même qu'Ariane fait respecter au compilateur.
- L'interface est en français.

## Les juges

Avant chaque commit qui touche le code :

```bash
python3 -m unittest discover -s tests
python3 extract/timetree.py --raw <campagne> --tag ocpp --out /tmp/model.json --html /tmp/ariane.html
node tests/navigation.js /tmp/ariane.html
python3 extract/codemodel.py --index <index.json> --root <faust> --page maquettes/deroule/index.html --out /tmp/code.json --html /tmp/ariane-code.html
node tests/navigation.js /tmp/ariane-code.html
node tests/notes.js
node tests/draw.js
node tests/since.js
node tests/app.js
python3 extract/codemodel.py --index <index.json> --root <faust> --entry compileOCPP --out /tmp/ocpp.json --html /tmp/pile.html
python3 tests/prints.py /tmp/ocpp.json
python3 tests/draw.py /tmp/ocpp.json
python3 tests/since.py /tmp/ocpp.json
node tests/pile.js /tmp/pile.html
node tests/ts.mjs
node tests/page-ts.mjs <markpage> /tmp/markpage.json /tmp/markpage.html
node tests/pile.js /tmp/markpage.html
```

Quand `web/ts/` a changé, sur markpage, faustcode, faustmodular et Ariane : `tests/liens-ts.mjs`, `tests/prints-ts.mjs`, et
`tests/couverture.mjs` sur faustcode (`webapp/index.html`) et sur Ariane (`web/index.html --give "#file=<modele.json>"`).

Quand `web/table.js`, `web/app.js`, `web/project.js` ou une feuille de style a changé, passer aussi les parties concernées avec
`BROWSER=firefox` et `BROWSER=webkit` (voir `web/README.md`).

`tests/navigation.js` ne sert que si l'ancienne page ou `extract/timetree.py` a changé ; `tests/app.js` et
`tests/pile.js`, que si `web/` ou le modèle a changé. `tests/pile.js` passe aussi sur ninja, tinyxml2 et markpage, qui
ont montré des défauts que Faust cachait. Ses parties (`SCENES=search`, `beside`, `notes`, `draw`, `table`, `names`, `keys`, `0`) et
celles de `tests/app.js` se lancent en même temps, trois ou quatre à la fois ; mais `progress` occupe tous les
cœurs : pas deux à la fois.

Les empreintes des annotations (`web/notes.js`) sont gardées dans le navigateur du lecteur : changer leur
calcul rend toutes ses annotations « à revoir ». Ne le faire que pour un défaut, dans `tests/prints.py` aussi. De même pour le tirage (`web/draw.js`,
`tests/draw.py`) : ce qui est condensé, l'ordre et la ligne qui rejoue un tirage ne changent pas, sinon une graine
déjà notée ne donne plus les mêmes fonctions. La version vue (`web/since.js`) est comparée par ses empreintes : si leur
calcul change, tout y paraît changé, et le texte gardé avec elle n'est plus reconnu.

Quand `reader/`, `web/cxx/` ou `extract/codeindex.py` a changé, les juges du lecteur en plus
(`tests/reader.py`, `tests/reader.js`, `tests/guessed.py`, voir le README), sur ninja et tinyxml2 en
entier et sur une unité de Faust sur 13.

Une maquette (`maquettes/`) essaie une vue sur un bout du compilateur ; elle obéit aux mêmes
règles : rien n'est deviné, ce qui est simulé est dit simulé.

`test_codeindex.py` passe un petit fichier C++ dont les faits sont connus par l'extraction (ordre
des appels, conditions, appels virtuels, fonctions passées comme valeur, classes locales,
marqueurs) ; il est sauté sans libclang. `navigation.js` vérifie, sur les deux modèles, que chaque
flèche est défaite par la flèche opposée et que l'historique du navigateur défait un saut. Une propriété de la spécification qui n'a pas de juge en reçoit un.

## Git

Pas de branche de session ; on travaille sur `main` local, recalé sur
`origin/main` avant de commencer et avant chaque commit, et on pousse une suite linéaire.

```bash
git fetch origin main && git rebase origin/main
git push origin HEAD:main
```

Jamais de `--force` sur main. Un travail convenu avec Yann part sur main aussitôt.

## Les spécifications

Au format markpage (en-tête YAML, bloc `::: toc+`, pas
de titre `#` dans le corps, partie formelle selon `AI-AUTHORING.md` de markpage). Vérifier avec
`npx -y @orlarey/markpage check specification/<note>.md`.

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

## État

Étape 1 du plan : le haut du déroulé, tiré de la sortie de `faust -time`. La page montre l'arbre
des phases marquées, leurs temps sur un corpus, et la part du temps qu'aucun marqueur ne nomme ;
la navigation (flèches, manette, historique, marqueurs, recherche) y fonctionne. Les fonctions,
les commentaires et les lignes viendront avec l'étape 2 (l'extraction par libclang).

`examples/campagne-20260927-ocpp.json` est le modèle de la campagne de temps de compilation du
27 septembre 2026 (faust dd7873809, `-lang ocpp -double`, 368 programmes, Mac M1). La mesure est à
refaire sur la tête de la branche.

## Usage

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

Ouvrir `ariane.html` dans un navigateur. La page `web/index.html` peut aussi lire un modèle par
`?model=model.json` quand elle est servie en HTTP, ou par un fichier déposé sur la page.

## Les touches

| Geste | Clavier | Manette |
| :--- | :--- | :--- |
| avancer, reculer dans le rang | → et ← | croix ou levier |
| descendre, remonter | ↓ et ↑ | croix ou levier |
| voir les lignes | Entrée | bouton A |
| défaire, refaire un déplacement | précédent et suivant du navigateur | boutons B et Y |
| marqueur suivant, précédent | N et Maj+N | gâchettes droite et gauche |
| chercher | / | — |
| largeur égale ou proportionnelle au temps | T | — |

## Organisation

```text
specification/   les spécifications (markpage)
extract/         l'extraction : timetree.py lit faust -time (étape 1)
web/             la page statique : index.html, ariane.css, ariane.js
examples/        des modèles d'exemple
tests/           les juges : test_timetree.py (le lecteur), navigation.js (la navigation)
```

## Tests

```bash
python3 -m unittest discover -s tests
```

```bash
node tests/navigation.js ariane.html
```

Le second demande Playwright et un Chromium. Il vérifie que chaque flèche est défaite par la
flèche opposée, et que l'historique du navigateur défait un saut.

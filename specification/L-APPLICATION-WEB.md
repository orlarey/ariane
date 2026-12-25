---
title: Ariane, application web
subtitle: spécification v0, pour discussion, d'une adresse qu'on ouvre dans un navigateur pour explorer un projet C++, TypeScript ou JavaScript, pris sur GitHub ou sur le disque
author: Yann Orlarey
organization: EMERAUDE (GRAME/INRIA/INSA)
date: 24 décembre 2026
document-style: note-a4
language: fr
---

::: toc+
- **Le but** — ouvrir une adresse, choisir un projet, l'explorer.
- **Ce qu'on reprend, ce qui manque** — les applications existantes, et Ariane aujourd'hui.
- **Les principes** — six règles que l'application ne transgresse pas.
- **Le scénario** — de la page vide au lien qu'on envoie.
- **Ouvrir un projet** — un projet, ses versions, les quatre endroits d'où il vient.
  - **Les réglages d'un projet** — points de départ, dossiers écartés, infrastructure.
- **Lire le C++** — clang en WebAssembly, dans la page.
  - **Sans CMake** — ce qui se devine d'après les fichiers.
  - **Les options du projet** — les seules choses qui ne se devinent pas.
  - **Les branches non compilées** — grises, avec leur condition.
  - **Les bibliothèques absentes** — des noms sans définition.
  - **Le temps** — montrer d'abord ce qu'on lit.
- **Les modèles prêts** — un projet déjà lu, pour l'ouvrir aussitôt.
- **Lire TypeScript et JavaScript** — l'analyse dans la page.
  - **Les entités** — ce qui a une carte, ce qui n'en a pas.
  - **Les pas** — ce qu'un texte lance.
  - **Les points de départ** — une application web n'a pas de main.
  - **Ce qu'on ne sait pas résoudre** — montré comme tel.
  - **Ce que cela donne** — mesuré sur quatre applications.
- **Le modèle** — ce qui change dans le format.
- **L'interface** — la table à cartes, et ce qui l'entoure.
- **Les liens** — l'adresse suffit à retrouver la page.
- **Depuis ma dernière visite** — comparer deux versions.
- **Les lignes changées** — où une fonction a changé, et ce qu'il y avait avant.
  - **L'ancien texte** — gardé dans le navigateur.
  - **Ce qui a changé dans un texte** — la définition, et ce qu'elle garantit.
  - **Ce que montre la carte** — les marques, et les touches A et E.
  - **Mesuré sur Faust** — combien d'endroits, et où.
- **Ce qui est gardé** — dans le navigateur, et nulle part ailleurs.
  - **Le même commit** — le modèle est repris tel quel.
  - **Un autre commit** — on ne relit que les unités touchées.
  - **La réserve** — des morceaux retrouvés par leur contenu.
- **La sûreté** — le texte d'un inconnu, les jetons des voisins.
- **La mise en ligne** — l'adresse, le dépôt, la publication.
- **Les juges** — chaque règle a le sien.
  - **Les navigateurs** — Chromium, Firefox, et le moteur de Safari.
- **Le plan** — quatre étapes, chacune utile seule.
- **Hors périmètre**
- **Les décisions à prendre**
:::

# Le but

Ariane montre aujourd'hui le compilateur Faust, dans une page fabriquée par un programme Python. Cette spécification en fait une **application web** : on ouvre une adresse, on choisit un projet, et on l'explore. Rien à installer, pas de compte, pas de serveur.

Un projet est du C++, du TypeScript ou du JavaScript. Il vient de GitHub ou d'un dossier du disque. Un lien peut mener à une fonction précise, dans une version précise.

Cette spécification complète [VOIR-CE-QUE-FAIT-LE-COMPILATEUR](VOIR-CE-QUE-FAIT-LE-COMPILATEUR.md), qui reste la référence pour le modèle, la règle des liens et la navigation. Le compilateur Faust devient un projet parmi d'autres.

# Ce qu'on reprend, ce qui manque

markpage, faustcode et faustmodular ont la même forme. Ariane la reprend.

```tsv
ce qu'elles ont en commun	ce qu'Ariane en fait
une page statique, publiée sur GitHub Pages à chaque commit de main	la même chose
tout le calcul dans le navigateur (mise en page, compilateur Faust en WebAssembly)	l'analyse du C++, de TypeScript et de JavaScript
un seul Ouvrir, sur plusieurs volumes : la bibliothèque du navigateur, le disque, GitHub	un seul Ouvrir : récents, modèles prêts, GitHub, disque
les dépôts GitHub lus sans compte, avec un jeton pour les dépôts privés	la même lecture ; Ariane n'écrit jamais
des liens vers un fichier à un commit donné	des liens vers une fonction à un commit donné
faustcode : pas d'étape de construction, les bibliothèques copiées dans vendor/	la même chose, comme le demande déjà CLAUDE.md
```

Ariane a déjà la page statique et la table à cartes (`maquettes/pile`). Un essai du 22 décembre 2026 a montré que l'extraction lit d'autres projets C++ sans changement : ninja 1.12.1 (472 fonctions indexées en 5 s) et tinyxml2 10.0.0 (417 en 1 s). Il manque de quoi ouvrir un projet depuis la page, lire un autre langage que le C++, et être en ligne.

# Les principes

Une adresse, rien à installer
:   des fichiers statiques, servis tels quels. Pas de serveur, pas d'étape de construction, pas de bibliothèque chargée d'ailleurs.

Le code reste dans le navigateur
:   la page ne parle qu'à son propre site et à GitHub, et à GitHub seulement pour lire le projet demandé. Pas de mesure d'audience.

Lire seulement
:   Ariane n'écrit jamais dans un projet, ni sur GitHub ni sur le disque.

Un fait ou rien
:   ce qui est affiché est écrit dans le code ou résolu par l'analyseur du langage. Un nom non résolu est montré comme tel. Il n'y a pas d'IA dans l'outil.

Le texte d'un projet est du texte
:   il n'est jamais exécuté, ni interprété comme du HTML.

Une seule table
:   la page est la même quels que soient le langage et l'origine du projet. Seul le modèle change.

# Le scénario

**Convenu le 23 décembre 2026.** Un onglet montre un projet, à un commit. L'adresse de l'onglet dit lequel, et cette adresse suffit.

La page vide
:   L'adresse nue d'Ariane montre toujours la même chose : de quoi ouvrir un projet, et rien d'autre. Elle ne rouvre pas la dernière table ; les projets récents sont là, à un clic.

L'ouverture
:   On donne un dépôt GitHub. Ariane cherche le dernier commit de sa branche et l'écrit aussitôt dans l'adresse. L'analyse commence par le fichier de départ, et la première carte s'ouvre sans attendre la fin.

La navigation
:   L'adresse suit ce qu'on regarde : elle dit à tout moment la pile de devant. **Partager** ne fait que la copier.

Un autre projet
:   **Ouvrir** reste dans l'en-tête. Il ouvre une page vide dans un nouvel onglet. La table en cours n'est jamais remplacée, et deux versions d'un projet se regardent côte à côte.

Le retour
:   Quand on rouvre une adresse déjà vue, l'analyse gardée par le navigateur resert. Si elle a été effacée, elle est refaite, et donne la même chose.

::: definition [Page]
Une **page** est déterminée par quatre choses : un projet p, un commit c de ce projet, les réglages r de l'analyse, et une pile $\pi$, c'est-à-dire un chemin dans le programme. L'adresse de la page les dit toutes les quatre.
:::

Tout le reste se range en deux espèces, et n'est pas dans l'adresse. Ce qui ne fait que gagner du temps : l'analyse gardée, le modèle prêt. Ce qui appartient au lecteur : le zoom, le plein écran, ses annotations, ses autres piles.

# Ouvrir un projet

::: definition [Projet, version, modèle]
Un **projet** est un ensemble de fichiers de code pris à un endroit : un dépôt GitHub ou un dossier du disque. Une **version** est un état de ces fichiers : un commit pour un dépôt, l'instant de la lecture pour un dossier. Le **modèle** d'une version est ce que la page affiche : les textes, les noms et leurs définitions, les pas. Il est calculé dans la page, ou d'avance.
:::

La page vide est le seul endroit d'où l'on ouvre un projet. Elle a quatre volets, le champ GitHub en tête :

Récents
:   les projets déjà ouverts, avec la version vue. Un clic rouvre la table où on l'avait laissée ; un autre lien mène à la dernière version de la branche.

Exemples
:   quelques projets dont Ariane connaît les réglages : le compilateur Faust, markpage, faustcode, faustmodular et Ariane elle-même. Ce sont des liens comme les autres, vers un dépôt et une branche. Quand un modèle prêt existe, ils s'ouvrent sans attendre.

GitHub
:   un champ reçoit `propriétaire/dépôt`, ou l'adresse d'une page du dépôt, avec ou sans branche, commit ou dossier. La lecture demande à `api.github.com` le commit de la branche et la liste des fichiers, soit deux requêtes, puis les fichiers un à un à `raw.githubusercontent.com`, comme le fait `StoreReader` de faustmodular. Un dépôt privé demande un jeton limité à la lecture de ce dépôt.

Disque
:   un dossier choisi dans la boîte du système, ou déposé sur la page. Chrome et Edge retiennent le dossier et peuvent le relire ; ailleurs, on le choisit de nouveau. On peut aussi ouvrir un fichier de modèle (`.json` ou `.json.gz`) produit par l'extraction. Un projet privé s'ouvre ainsi sans rien envoyer nulle part.

La page choisit comment lire :

```algorithm "Ouvrir un projet"
if le fichier est un modèle then
  l'afficher
else if le navigateur a gardé le modèle de cette version, avec ces réglages then
  l'afficher
else if un modèle prêt existe pour cette version, avec ces réglages then
  charger le modèle prêt et l'afficher
else if le projet a des fichiers C, C++, TypeScript ou JavaScript then
  les analyser dans la page, et afficher ce qui est lu à mesure
else
  dire que le langage n'est pas lu, et nommer ceux qui le sont
end
```

Pendant la lecture, la page dit où elle en est : fichiers reçus, puis analyse. **Réglages** dit ensuite combien de fichiers ont été analysés, et donne la liste de ceux qui sont écartés, faits par un outil, absents ou lus avec des erreurs. L'en-tête signale ceux qui n'ont pas pu être lus.

Un projet est lu dans un seul langage : le C++ (et le C), ou TypeScript et JavaScript ensemble. C'est celui qui a le plus de fichiers, une fois écartés ceux qu'on ne lit pas. **Réglages** dit combien chacun en a, et permet de lire l'autre. Ariane elle-même a 25 fichiers JavaScript et un fichier C++ : elle est lue comme du JavaScript.

## Les réglages d'un projet

Un fichier `ariane.json`, à la racine du projet, est facultatif :

```json "ariane.json"
{
  "sources": ["src/", "packages/"],
  "ecarter": ["vendor/", "*.min.js"],
  "departs": ["src/main.ts"],
  "infrastructure": ["src/util/"],
  "langage": ["typescript"]
}
```

`sources`
: Les dossiers lus. Par défaut, tout le projet.

`ecarter`
: Ce qu'on n'y lit pas. Par défaut, en TypeScript et en JavaScript : les bibliothèques copiées (`vendor/`, `third_party/`), ce qui est construit (`dist/`, `build/`, `out/`, `coverage/`, `*.min.js`), les tests (`tests/`, `e2e/`, `bench/`, `*.test.*`, `*.spec.*`) et les exemples (`examples/`). `node_modules/` n'est jamais lu. Un fichier `*.d.ts` ne sert qu'à trouver les types. Un fichier fait par un outil est écarté quel que soit son nom : il finit par `sourceMappingURL`, ou il a une ligne de code de plus de 5 000 caractères.

`departs`
: Les points de départ, s'ils ne sont pas ceux de la règle ci-dessous.

`definitions`
: Pour le C++, les options de compilation du projet, par exemple `OCPP_BUILD`.

`langage`
: `c++` ou `typescript`, quand ce n'est pas celui qui a le plus de fichiers.

`infrastructure`
: Les chemins dont les fonctions ne sont pas des pas. Leur nom reste un lien.

Pour un projet dont on n'est pas l'auteur, les mêmes réglages se font dans la page, et le navigateur les garde. Pour un projet C++, la liste actuelle `extract/infrastructure.txt` devient le champ `infrastructure` du projet Faust.

# Lire le C++

Le lecteur est clang 18, compilé en WebAssembly avec les règles de l'extraction actuelle (`extract/codeindex.py`), récrites en C++ : les mêmes noms, les mêmes pas, les mêmes identifiants. Il s'exécute dans des *workers* de la page, sur les fichiers pris sur GitHub ou sur le disque. Il est **construit et jugé** depuis le 23 décembre 2026.

```tree "Le lecteur C++"
ariane
  reader                pour le construire et l'essayer
    reader.cpp          les règles, en C++ sur libclang
    headers.py          réunit les en-têtes du système
    build.sh            refait tout, à versions fixées
    read.mjs            le même lecteur, dans Node
  web
    cxx                 ce que la page charge
      reader.wasm.gz    le lecteur, 7,5 Mo
      headers.json.gz   1 271 en-têtes, 2,6 Mo
      commands.js       devine les commandes
      read.js           partage les unités entre workers
      merge.js          réunit leurs réponses
      version.json      ce dont dépendent les réponses gardées
```

L'extraction en Python reste : elle est le juge du lecteur. Chaque unité est lue par les deux, avec la même commande, et chaque fait est comparé :

```tsv
projet	unités comparées	faits comparés	différences
tinyxml2 10.0.0	2 sur 2	14 419	0
ninja 1.12.1	29 sur 29	36 234	0
Faust 06377ae	21 sur 261 (une sur 13)	301 681	0
```

## Sans CMake

clang demande une commande de compilation par fichier. Sur un projet ordinaire, c'est CMake qui les écrit. La page n'a pas CMake ; elle les devine :

Les unités
:   sont tous les fichiers `.c`, `.cc`, `.cpp` et `.cxx` du projet, sauf les tests et les exemples. Une bibliothèque faite seulement d'en-têtes se lit par ses en-têtes.

Les dossiers d'en-têtes
:   se lisent dans les `#include`. Si le projet contient `compiler/tlib/tree.hh` et qu'un fichier demande `"tree.hh"`, alors `compiler/tlib` est un de ces dossiers. Un dossier que seuls des `"x"` demandent ne sert qu'à eux : le `getopt.h` de ninja ne doit pas cacher celui du système.

Les en-têtes du système
:   sont ceux de Linux, fournis par la page : la bibliothèque standard du C++, celle du C, et ceux de clang.

La norme
:   est C++20 avec les extensions de GNU, que presque tous les projets supposent. Elle se règle.

Ce qui est écarté (les tests, les exemples, `third_party/`, `vendor/`, `build/`) et les en-têtes introuvables sont listés, comme le reste.

Le juge compare l'index que fait la page à celui de l'extraction en Python, qui suit les commandes de CMake. Sans aucun réglage :

```tsv
mesure	Faust 06377ae	ninja 1.12.1	tinyxml2 10.0.0
unités devinées, pour les unités réelles	272 pour 261	38 pour 29	3 pour 3
unités réelles oubliées	0	0	0
fonctions perdues	3 sur 9 221	0 sur 472	0 sur 417
noms perdus, ou menant ailleurs	0,72 % de 139 043	0,47 % de 5 929	0 sur 5 014
appels perdus, vers une fonction du projet	0,66 % de 43 506	0,58 % de 1 215	0 sur 2 071
```

Les noms comptés ici sont ceux qui mènent hors de leur fonction ; les variables locales n'y sont pas. Les unités en plus sont celles que CMake écarte sur cette machine : le code pour Windows de ninja, les dorsaux LLVM de Faust.

## Les options du projet

Presque tout ce qui manque dépend d'une option du projet, testée par un `#if` : `#ifdef OCPP_BUILD` dans `libcode.cpp`, `#ifdef USE_PPOLL` dans ninja. C'est peu, mais c'est important : la création du générateur ocpp en fait partie.

La page dresse donc la liste des macros que le projet teste sans jamais les définir. Elle met à part celles qui commencent par un souligné, réservées au système et au compilateur. Il en reste 86 dans Faust, les plus testées en tête, et 7 dans ninja. On coche celles qu'on veut, et les unités concernées sont relues. Un auteur peut écrire son choix dans `ariane.json`.

Avec les 17 options `*_BUILD` de la configuration `regular`, la page retrouve toutes les fonctions de Faust, tous leurs appels et tous les noms. Vingt noms sur 139 043 mènent à une autre déclaration du même type : `tvec`, par exemple, est écrit à la fois dans `tree.hh` et dans `dsp_factory.hh`, et la première lue l'emporte.

## Les branches non compilées

La carte montre le texte entier, donc aussi les branches de `#if` que la compilation n'a pas gardées. Leurs noms n'ont pas de lien. Pour que ce manque se voie, elles sont **grises**, et leur première ligne dit « non compilé ».

::: definition [Branche non compilée]
Pour une unité $u$ et un fichier $f$ qu'elle lit, soit $S(u, f)$ l'ensemble des suites de lignes que clang a sautées dans $f$, chacune entre deux directives. Une ligne de $f$ est non compilée quand elle est dans une suite de $S(u, f)$ pour **toutes** les unités $u$ qui lisent $f$, et qu'aucun nom n'est résolu entre ces deux directives.
:::

Une branche que garde une seule unité est donc compilée. La seconde condition sert aux fichiers inclus plusieurs fois dans la même unité, chaque fois avec d'autres macros : clang ne dit ce qu'il a sauté que pour la première fois.

La condition est écrite, jamais évaluée. Pour un `#ifdef`, elle est sur la ligne même. Pour un `#elif` ou un `#else`, la page rappelle les directives qui y mènent, avec leur ligne : « non compilé : #else de #ifndef _WIN32 (l. 37) ». Quand la condition teste une option que l'on peut cocher, son nom est un bouton, qui ouvre les réglages sur cette option.

Dans Faust 06377ae, avec les commandes de CMake, 331 branches ne sont pas compilées, soit 5 841 lignes dans 92 fichiers.

## Les bibliothèques absentes

Une bibliothèque absente (LLVM, Qt) laisse des noms sans définition. Ils sont montrés comme les noms non résolus. Le reste du fichier est lu comme si l'en-tête était là : clang est prié de continuer après un en-tête introuvable, sinon il renonce aux patrons de classes, et avec eux à la plupart des noms qui suivent.

Un fichier lu avec des erreurs montre moins de choses, et parfois d'autres. Quand plusieurs unités lisent le même fichier, celles qui n'ont pas d'erreur passent donc avant les autres. Si toutes en ont, un nom est un lien dès que l'une d'elles le résout.

## Le temps

Mesuré le 23 décembre 2026 dans Chromium, sur les quatre cœurs d'une machine ordinaire, avec quatre workers :

```tsv
mesure	Faust, 17 options	ninja	tinyxml2
unités lues	272	43 (38 depuis)	3
lecteur chargé et prêt	0,3 s	0,3 s	0,3 s
première unité lue	7 s	2,5 s	1,9 s
dernière unité lue	2 min 37 s	13 s	3 s
mémoire, au plus, par worker	334 Mo	134 Mo	134 Mo
unités perdues	0	0	0
```

Le chargement est mesuré sur un serveur local ; il faut y ajouter la réception de 10 Mo, la première fois. L'extraction en Python, hors du navigateur, demande 2 min 55 s pour le même Faust. Trois choses rendent l'attente supportable :

- **On montre d'abord ce qu'on lit.** Le fichier du point de départ est analysé le premier, et sa carte s'ouvre après quelques secondes. Les autres suivent, en commençant par ceux que la carte au front appelle. L'en-tête dit combien de fichiers restent à lire.
- **On ne lit les en-têtes du C++ qu'une fois.** Le premier worker précompile ceux que le projet demande, pendant que les autres lisent déjà ; tous s'en servent ensuite. Faust passe ainsi de 3 min 33 s à 2 min 37 s au plus, et l'index est le même. Une unité qui a des erreurs avec eux est relue sans eux : c'est le texte du projet qui compte.
- **On ne relit que ce qui a changé** depuis la dernière lecture, même quand c'est un autre commit. La règle est dans « Ce qui est gardé ».

Sans aucune option, le même Faust est lu en 2 min 46 s dans Chromium, en 3 min 23 s dans Firefox 162, et en 3 min 10 s dans WebKitGTK 2.52, le moteur de Safari construit pour Linux. Aucune unité n'est perdue, et l'index a autant de fonctions et de noms dans les trois.

Dans l'application entière, dans Chromium, sur la même machine, avec un GitHub joué par le juge (la réception n'est donc pas comptée) :

```tsv
mesure	Faust, 17 options	ninja
première carte	8 s	5 s
tout est lu	2 min 32 s	15 s
la page rouverte, sans réseau	0,3 s	moins de 0,3 s
```

Tout ce que le navigateur garde de Faust pèse 14 Mo. Pendant la lecture, la page n'est jamais restée plus d'un quart de seconde sans répondre.

Le lecteur n'utilise pas la mémoire partagée entre workers : elle demande des en-têtes HTTP que GitHub Pages ne permet pas de choisir.

**Un arrêt de clang ne perd qu'une unité.** Le worker est remplacé, et l'unité est montrée comme non lue, avec la raison. Un test le provoque ; ce n'est arrivé sur aucun des trois projets.

# Les modèles prêts

Un modèle prêt est un projet déjà lu, publié avec l'application. Il évite l'attente : le modèle entier de Faust s'ouvre en moins d'une seconde, dans les trois navigateurs essayés. Le préparer prend 5 minutes sur quatre cœurs, dont 2 pour le juge des liens, qui n'y trouve aucun écart sur 278 184 noms. Il n'est jamais nécessaire : s'il manque, la page lit le projet.

Le dépôt d'Ariane liste ces projets dans `web/projets.json`, avec leur branche et leurs réglages. Seuls ceux du C++ sont préparés : un projet TypeScript est lu par la page en quelques secondes. `reader/ready.mjs` les parcourt, chaque nuit et à chaque commit de `main`, dans l'action GitHub qui publie le site. Pour chaque projet dont la branche a bougé, ou quand le lecteur, les règles qui font un modèle ou les réglages ont changé :

1. il prend le commit avec git, sans rien exécuter du projet ;
2. il le lit dans Node, avec le lecteur, les commandes devinées et les réglages de la page : le modèle est le même, octet pour octet ;
3. il passe le juge des liens (`tests/liens.py`) ;
4. il écrit le modèle, et à côté le texte de la licence du projet, toujours servi comme du texte (`.txt`), jamais comme une page.

Un projet sans licence à sa racine, dont une unité est perdue, dont le point de départ manque, ou qui échoue au juge, n'est pas publié. La version précédente reste, et l'action le signale.

Un exemple de la page vide s'ouvre ainsi à la dernière version déjà lue, dont la date est dite ; un second lien mène à la dernière version de la branche. Ouvrir un modèle prêt ne demande rien à GitHub. Changer ses réglages fait lire le projet dans la page, comme un autre.

Les modèles sont dans le même site : `modeles/index.json` en donne la liste, et `modeles/grame-cncm-faust-<commit>.json.gz` le contenu. Celui du compilateur Faust pèse 2,7 Mo. On garde les dix dernières versions de chaque projet, soit 27 Mo pour Faust ; un site GitHub Pages peut en contenir 1 000. Ils sont conservés entre deux nuits dans une *release* du dépôt, et non dans son historique, qui ne grossit donc pas.

**Un modèle contient le texte du projet.** On ne publie ainsi que des projets publics, dont la licence permet de redistribuer le code. Un projet privé, comme `orlarey/faust`, se lit dans la page, depuis le disque.

# Lire TypeScript et JavaScript

L'analyseur est celui de TypeScript, version 6.0.3, écrit en JavaScript et copié dans `web/vendor/`. Il résout les noms des deux langages, avec les types quand ils sont écrits et ceux qu'il déduit. Il pèse 1,6 Mo compressé, et ses descriptions des bibliothèques standard 0,4 Mo. La page ne les charge que si le projet en a besoin, dans un *worker*, pour rester utilisable pendant l'analyse. `node reader/vendor.mjs --check` vérifie que la copie est celle du paquet publié. La version 7 est un programme natif, distribué par système : elle ne s'exécute pas dans une page.

Le projet est lu sans ses bibliothèques installées : `node_modules` n'est pas dans le dépôt. Les paquets du projet lui-même sont reliés à leurs sources, d'après le nom que donne leur `package.json`.

## Les entités

Les entités de la spécification de référence restent les mêmes. Trois s'ajoutent, le module, la page et la propriété :

```adt
Entite ::= Fonction(f)       (* un corps et un nom *)
         | Classe(c)         (* classe ou interface *)
         | Enumeration(t)
         | Typedef(t)        (* type *)
         | Globale(v)        (* variable du module *)
         | Module(m)         (* un fichier, ou un script de page *)
         | Page(h)           (* une page HTML *)
         | Champ(c, x)
         | Propriete(o, x)   (* écrite dans un objet *)
         | Methode(c, g)     (* sans corps : interface, abstraite *)
         | Constante(t, k)
         | Locale(f, v)
```

Elles se lisent ainsi dans TypeScript et JavaScript :

Une fonction
:   est une déclaration `function`, une méthode, un constructeur, un accesseur, ou la fonction donnée comme valeur à une variable, à une propriété ou à un champ de classe. Son nom est celui de la variable, de la propriété ou du champ. Ce qui n'a pas de nom à soi porte son mot-clé : `constructor`, `default`, `class`.

Une fonction anonyme
:   n'a pas de carte. `bouton.addEventListener("click", () => { … })` fait partie du texte qui l'écrit, et ses pas sont des pas de ce texte. Leur condition dit à quoi la fonction a été passée : « passée à `addEventListener` ». Il y en a beaucoup : 1 216 dans markpage, pour 2 004 fonctions nommées.

Un module
:   est un fichier, ou un `<script>` écrit dans une page HTML. Son texte est ce qu'il exécute à son chargement. Les fonctions et les classes qu'il déclare y sont repliées sur leur première ligne ; une ligne d'où le module lance quelque chose reste visible. Le commentaire en tête du fichier est celui de la carte, et n'est pas répété dans le texte.

Une page
:   est un fichier HTML. Ses pas sont ses scripts, dans l'ordre où le navigateur les exécute. Le code écrit dans un attribut, comme `onclick="…"`, n'est pas lu.

Un nom importé
:   désigne ce qui est exporté, et non la ligne `import`. On passe à travers les réexportations. Le nom du fichier, dans un `import` ou un `src`, mène au module.

Une propriété
:   d'un objet mène au champ de l'interface ou du type quand l'analyseur le trouve, sinon à la ligne de l'objet qui l'écrit. Une propriété dont la valeur nomme une fonction, comme dans `{ fermer }`, est cette fonction.

Un script ordinaire
:   partage ses noms avec les autres scripts de ses pages. Un module, ou un script seul sur sa page, garde les siens. Deux pages qui ne se rencontrent pas ne mélangent donc pas leurs noms.

La règle (Lien) ne change pas : tout nom résolu en une entité du projet est un lien vers sa définition, et aucun autre nom n'en est un.

## Les pas

Comme dans la spécification de référence, résout(n) est l'entité que désigne le nom n, et appelé(n) dit que n est le nom d'une fonction appelée, ou passée comme valeur. Il faut quatre relations de plus :

écrit(T, f)
: Le texte T écrit la fonction f comme valeur d'une propriété d'objet ou d'un champ de classe.

charge(T, m)
: T contient `import("m")`, `import "m"` sans nom, ou `new Worker("m")`.

candidat(T, m)
: T contient un `import(e)` dont l'adresse e est calculée, et m est un des fichiers qu'elle peut désigner.

redéfinit(f, g)
: La méthode f, qui a un corps, redéfinit la méthode g.

Un texte T lance une fonction ou un module, ce qu'on note pas(T, x), dans cinq cas :

```inference (Appel)
n ∈ noms(T); \mathsf{appelé}(n); \mathsf{résout}(n) = Fonction(f)
---
pas(T, f)
```

```inference (Valeur)
\mathsf{écrit}(T, f)
---
pas(T, f)
```

```inference (Import)
charge(T, m)
---
pas(T, m)
```

```inference (Import calculé)
candidat(T, m)
---
pas(T, m)
```

```inference (Méthode redéfinie)
n ∈ noms(T); \mathsf{appelé}(n); \mathsf{résout}(n) = Methode(c, g); \mathsf{redéfinit}(f, g)
---
pas(T, f)
```

Une fonction passée ou écrite comme valeur sera peut-être appelée ; le pas ne dit pas quand. C'est la règle déjà suivie pour le C++. Un module chargé par `import(…)` rend ses exports à celui qui le charge : quand l'analyseur ne sait pas lesquels sont utilisés, tous sont atteints, sans être des pas. En faire des pas aurait montré comme lancé ici ce qui ne l'est peut-être nulle part. Il en est de même des fonctions que `new C()` donne aux champs de C.

Les deux dernières règles donnent plusieurs cibles. La page les montre comme un choix, ainsi qu'elle le fait pour un appel virtuel, et ne choisit pas à la place du lecteur.

Import calculé
:   `` import(`./views/${nom}.js`) `` : les parties écrites du nom suffisent à dire quels fichiers du projet conviennent. Ce sont les candidats. Une partie après `?` est ignorée. Sans aucune partie écrite, il n'y a pas de candidat, et la page le dit.

Méthode redéfinie
:   une classe redéfinit les méthodes de celle qu'elle étend et des interfaces qu'elle déclare ; un objet littéral, celles du type que l'analyseur lui attend. Une redéfinition ne devient candidate que si son module est atteint : ce qui n'est jamais chargé ne peut pas être appelé.

Un `import` ordinaire, qui apporte des noms, n'est pas un pas : ses noms sont des liens. Le module importé est quand même exécuté, et donc atteint.

## Les points de départ

Une application web n'a pas de `main`. Elle part des scripts de ses pages, puis répond à ce que fait l'utilisateur. Ces réponses sont des fonctions passées à `addEventListener` ou à une autre fonction. Nommées, la règle (Appel) les atteint ; anonymes, elles font partie du texte qui les écrit. Il reste à trouver les premiers textes : ce sont les pages.

::: definition [Points de départ]
Les **points de départ** d'un projet sont, dans l'ordre : ceux de ses réglages, s'il en a ; sinon ses pages HTML qui ont un script ; sinon les modules qu'aucun autre module du projet n'importe. Pour le C++, c'est la fonction `main`, ou celles que nomment les réglages.
:::

La dernière règle sert aux bibliothèques et aux programmes en ligne de commande. Un seul point de départ ouvre sa carte aussitôt. Plusieurs forment une liste, où l'on choisit : les pages d'abord, puis les modules qu'aucun autre ne charge, avec le nombre de textes où chacun mène. markpage a ainsi 9 pages et 12 modules de cette sorte, faustmodular 2 et 13, faustcode 2 et 6. Le point choisi est écrit dans l'adresse.

La **tranche** est, comme aujourd'hui, l'ensemble des fonctions atteintes depuis les points de départ en suivant les pas. Le modèle contient aussi les fonctions non atteintes, et la page peut en donner la liste : ce sont du code mort, ou des appels que l'analyse ne voit pas.

## Ce qu'on ne sait pas résoudre

JavaScript n'écrit pas ses types. Un membre d'un objet dont l'analyseur ne connaît pas le type n'a pas de définition connue. Ariane le montre alors comme les noms des autres bibliothèques, sans lien.

La page ne propose pas de définition d'après le seul nom : `ouvrir` peut désigner dix méthodes. La recherche (/) les donne toutes, et le lecteur choisit.

C'est aussi la limite de la tranche. Une méthode appelée seulement sur un objet sans type n'est pas atteinte, ni ce qu'elle appelle. Un objet posé sur `window` par un module et repris par un autre est dans ce cas. Le juge de la fermeture compte ces fonctions quand elles s'exécutent : 10 sur 545 dans faustcode, aucune dans Ariane.

## Ce que cela donne

Le lecteur construit a été mesuré le 24 décembre 2026 sur quatre applications, bibliothèques copiées écartées, sans rien installer :

```tsv
mesure	markpage e26034a	faustmodular aae1cce	faustcode 0a74c0c	Ariane
langage	TypeScript	TypeScript	JavaScript	JavaScript
fichiers et lignes	142 et 44 688	121 et 24 982	60 et 20 872	26 et 8 564
fonctions nommées	2 004	1 523	1 008	1 006
dont avec un commentaire de trois mots ou plus	1 028 (51 %)	705 (46 %)	549 (54 %)	316 (31 %)
dont atteintes depuis les pages	1 856 (93 %)	1 371 (90 %)	872 (87 %)	965 (96 %)
noms écrits	68 729	57 002	37 791	40 507
dont liens dans le projet	53 217	44 876	27 784	28 485
dont noms de bibliothèques connues	12 745	10 460	5 885	4 143
dont sans définition connue	2 767 (4 %)	1 666 (3 %)	4 122 (11 %)	7 879 (19 %)
de l'adresse à la première carte, dans Chromium	4,0 s	4,0 s	3,2 s	3,5 s
rouvert	0,2 s	0,2 s	0,2 s	0,2 s
```

Le temps comprend le chargement de l'analyseur et la réception des fichiers, donnés par le juge sur la même machine. Le temps du réseau s'y ajoute, et n'a pas été mesuré. Presque tous les noms sans définition sont des membres d'objets sans type : 4 025 sur 4 122 dans faustcode, 7 700 sur 7 879 dans Ariane, dont le code n'écrit aucun type.

Les règles viennent d'un essai du 23 décembre. Sans les imports calculés, les fonctions écrites comme valeurs et les paquets du projet, on n'atteignait que 1 247 fonctions de markpage, et moins de la moitié de celles de faustcode.

# Le modèle

Le format devient `ariane-model/4`. La page lit encore `ariane-model/3`. S'ajoutent :

```tsv
champ	ce qu'il dit
langage	typescript ; absent pour le C++
projet et version	le dépôt, la branche, le commit et sa date, ou le nom du dossier
departs	la liste des points de départ, au lieu d'un seul
modules et pages	des textes comme ceux des fonctions, avec les lignes à replier
propriétés	celles des objets : leur nom, le texte qui les écrit, leur ligne
marques	où sont les commentaires et les textes littéraux de chaque fichier, que le JavaScript ne permet pas de reconnaître sans l'analyseur
```

Les fichiers non lus, et pourquoi, sont dans le rapport de lecture, gardé à côté du modèle.

Les empreintes d'une fonction, celle de son corps et celle de ses commentaires, n'y sont pas : la page les calcule depuis les textes du modèle ([RELIRE-LE-CODE](RELIRE-LE-CODE.md)).

L'**identifiant** d'une entité ne contient jamais de numéro de ligne. En C++, c'est l'USR de clang, comme aujourd'hui. En TypeScript, c'est le chemin du fichier et le nom qualifié : `src/main.ts#ouvrir.fermer` pour la fonction `fermer` écrite dans `ouvrir`. Deux entités de même nom dans le même texte sont distinguées par leur rang (`~2`). Un module a le chemin de son fichier ; un script écrit dans une page, `index.html#script`.

# L'interface

La table à cartes de `maquettes/pile` devient la page de l'application, dans `web/`. Ses cartes, ses piles, sa recherche et ses post-it ne changent pas. Cinq choses changent autour :

L'en-tête
:   tient sur une ligne : Ariane, **Ouvrir**, le nom du projet et sa version, **Chercher**, **Partager**, le zoom, le plein écran, **Aide**. L'explication des touches, qui occupe aujourd'hui le haut de la page, passe dans Aide (touche ?).

Le zoom
:   agrandit ou réduit la table, et non l'en-tête : de 50 % à 200 %. Deux boutons, ou Ctrl (⌘ sur un Mac) avec +, − et 0, ou le pincement sur un pavé tactile. Les touches + et − seules gardent leur rôle. Le zoom du navigateur n'aurait pas convenu : dans Chrome, il s'applique à toutes les pages de `orlarey.github.io`.

Le plein écran
:   un bouton, ou la touche F. Le navigateur se réserve Échap pour en sortir ; Retour arrière ferme donc aussi la carte au front, en plein écran comme ailleurs.

Marquer
:   C et un chiffre annotent la carte au front, avec une note si l'on veut ; L ouvre la liste, N mène à la suivante, quand il ne suit pas les changements. [RELIRE-LE-CODE](RELIRE-LE-CODE.md) décrit ces annotations. Elles étendent les marques « il manque un commentaire » de l'ancienne page.

La carte d'un module
:   a le même aspect qu'une carte de fonction. Une ligne repliée porte le nom de ce qu'elle déclare, qui est un lien, et dit combien de lignes elle cache. Un tirage au sort de fonctions prend aussi les modules qui lancent quelque chose à leur chargement ; il ne compte que leurs lignes visibles.

L'ancienne page (le déroulé en rangs, et les phases de `-time`) va dans `maquettes/deroule/`, avec ses juges. Elle servira de nouveau à l'étape de l'exécution.

# Les liens

L'adresse de la page dit ce qui est ouvert :

```ebnf
lien = adresse, [ "?", projet, [ "&ref=", version ], { reglage }, { "&at=", entite } ];
projet = "repo=", proprietaire, "/", depot;
version = commit | branche | etiquette;
reglage = "&src=", dossier | "&not=", motif | "&from=", entite | "&def=", definition | "&lang=", langage;
entite = nom | identifiant;
```

Par exemple :

```text
?repo=grame-cncm/faust&ref=06377aec30&at=compileOCPP
?repo=grame-cncm/faust&ref=06377aec30&at=generateCode&at=compileOCPP
?repo=ninja-build/ninja&ref=v1.12.1&def=USE_PPOLL
?repo=orlarey/markpage&ref=e26034a&at=src/share-url.ts%23encodeShareContent
```

Le premier ouvre le plus court chemin de `main` à `compileOCPP` ; le deuxième, deux cartes seulement.

La version
:   Un lien écrit à la main peut l'omettre (la branche par défaut), ou nommer une branche ou une étiquette. À l'ouverture, la page la remplace dans l'adresse par le commit, réduit à ses dix premiers caractères ; GitHub accepte cette forme. Un lien copié montre donc la même chose dans un an.

Les réglages
:   Ils changent le résultat de l'analyse, et sont dans l'adresse quand ils ne sont pas ceux du projet : son `ariane.json` à ce commit, ou ceux qu'Ariane fournit pour lui. `src`, `not`, `from`, `def` et `lang` sont les champs `sources`, `ecarter`, `departs`, `definitions` et `langage`. Chacun, s'il est présent, remplace le champ entier ; vide, il l'annule. Le champ `infrastructure` ne change que la présentation, et n'y est pas.

La pile
:   Les `at` successifs sont les cartes de la pile de devant, de la première à la dernière. Une entité y est écrite par son nom qualifié s'il n'en désigne qu'une ; sinon par son fichier et son nom, `src/a.cpp#main` ; sinon par son identifiant. Dans une adresse, `#` s'écrit `%23`. `from` nomme de même les points de départ.

Ouvrir un lien refait la pile :

```algorithm "Ouvrir la pile d'un lien"
if le lien n'a pas de pile then
  reprendre la table gardée pour ce projet et ce commit, ou montrer le point de départ
else if la table gardée a cette pile au front then
  reprendre la table entière
else if le lien n'a qu'une entité then
  l'ouvrir par le plus court chemin depuis un point de départ, comme la recherche
else
  ouvrir la première entité
  for chaque entité suivante do
    l'ouvrir par le premier lien qui y mène dans la carte précédente, sinon seule
  end
end
```

- Quand plusieurs entités portent un nom écrit à la main, la recherche s'ouvre avec ce nom.
- Si une entité n'existe pas dans cette version, la page le dit, et ouvre la pile jusque-là.
- Pendant la première lecture, les unités dont le texte contient les noms du lien sont lues avant les autres.
- L'adresse est remplacée, et non ajoutée à l'historique : le bouton Retour du navigateur quitte le projet. Défaire et refaire restent Ctrl+Z et Maj+Ctrl+Z.
- Un dossier du disque n'a pas de lien : l'adresse reste nue, et Partager le dit. Un dépôt privé en a un ; qui l'ouvre doit avoir son propre jeton.

# Depuis ma dernière visite

Le code change plus vite qu'on ne le lit. L'application retient la version qu'on a marquée comme vue, et montre ce qui a changé depuis.

## La version vue

La première version d'un projet lue en entier dans ce navigateur est prise comme version vue : avant elle, il n'y a pas de dernière visite. Ensuite, seul **Tout marquer comme vu** la remplace par la version ouverte. Ouvrir une version ne suffit donc jamais à faire oublier ce qu'on n'a pas lu.

Il y a une version vue par projet et par réglages. Partir d'une autre fonction, ou cocher une option, change ce qui est atteint : comparer ces deux lectures dirait nouvelles des fonctions qui ne le sont pas.

On n'en garde aujourd'hui que les empreintes, avec le nom et la place de chaque entité ; les lignes changées demanderont d'en garder aussi le texte. La version vue s'ouvre par un lien, dans un autre onglet, à la même fonction.

## La même entité

Soient $V_1$ la version vue et $V_2$ la version ouverte. On compare les entités qui ont une carte et que les points de départ atteignent. Pour une entité f, h(f) est l'empreinte de son corps et c(f) celle de ses commentaires, définies dans [RELIRE-LE-CODE](RELIRE-LE-CODE.md).

::: definition [La même entité]
Une entité de $V_1$ et une de $V_2$ sont **la même** si elles ont le même identifiant. Celles qui restent sont ensuite rapprochées, à sorte égale (fonction, classe, macro…), en trois passes : même nom, même fichier et même corps ; puis même corps ; puis même nom et même fichier. Une passe ne rapproche deux entités que si chacune est seule de son côté, parmi celles qui restent, à avoir ce que la passe demande. On recommence tant qu'une passe a rapproché quelque chose.
:::

La deuxième passe retrouve ce qui a été renommé ou déplacé. La troisième retrouve une fonction dont les paramètres ont changé : clang met leurs types dans l'identifiant. Il y met aussi la position d'une macro ou d'une classe locale, et c'est la première passe qui les retrouve. Entre les versions de Faust du 16 et du 23 décembre 2026, sans ces passes, 20 fonctions, 90 macros et 4 classes présentes des deux côtés seraient dites à la fois nouvelles et retirées.

## Les états

```math
\text{état}(g) =
\begin{cases}
  \text{nouvelle} & \text{si g n'a pas de même entité dans } V_1 \\
  \text{changée} & \text{si } h(f) \neq h(g) \\
  \text{recommentée} & \text{si } h(f) = h(g) \text{ et } c(f) \neq c(g) \\
  \text{renommée, ou déplacée} & \text{si } h(f) = h(g),\ c(f) = c(g), \text{ et son nom ou son fichier diffère} \\
  \text{inchangée} & \text{sinon}
\end{cases}
```

où f est la même entité que g dans $V_1$. Une entité de $V_1$ qui n'a pas de même entité dans $V_2$ est **retirée**.

À revoir
:   Une entité changée, qui a un commentaire, et dont le commentaire est resté le même, est aussi signalée « commentaire à revoir » : il décrit peut-être l'ancien code. C'est l'état prévu par la spécification de référence.

Nouvelle, retirée
:   La page n'a que le code atteint. « Nouvelle » veut dire nouvelle, ou atteinte depuis peu ; « retirée », retirée, ou plus atteinte. Le panneau le dit.

Renommée, déplacée
:   Il n'y a rien à relire dans son texte : elle n'est pas comptée dans les changements. Ce qui l'appelle par son nouveau nom, si.

Le module (en TypeScript et en JavaScript)
:   montre le commentaire de ce qu'il déclare. Changer ce commentaire rend donc « recommentés » la fonction et son module. Sur les trois commits d'Ariane essayés, un seul module est signalé pour cela seul : `web/notes.js`, à cause du commentaire de sa fonction `open`.

Une limite
:   L'empreinte ne parle que du texte. Une fonction inchangée peut se comporter autrement parce qu'une autre, qu'elle appelle, a changé.

## Ce que montre la page

À l'ouverture d'une version plus récente, l'en-tête dit « 34 changements depuis le 12 décembre », qui est le jour où l'autre a été marquée comme vue. Ce nombre compte les fonctions nouvelles, changées et recommentées ; c'est ce qu'il y a à lire. Dans une fenêtre étroite, la date n'est que dans le panneau.

N et Maj+N
:   mènent à la suivante et à la précédente, dans l'ordre du déroulé, par le plus court chemin depuis le départ. L'en-tête dit alors « Changement 3 sur 34 ». N ne suit qu'une liste à la fois : le tirage en cours s'il y en a un ; sinon, des changements et des annotations, la liste où l'on a choisi en dernier. À l'ouverture, ce sont les changements, sauf si des réponses attendent d'être relues. **Suspendre**, choisir une annotation dans sa liste ou déposer un fichier de réponses rend N aux annotations ; **Reprendre**, ou choisir un changement dans le panneau, le ramène.

La carte
:   porte son état dans sa bande : « nouvelle », « changée », « changée · commentaire à revoir », « recommentée », « renommée », « déplacée ».

Le panneau (D)
:   nomme les deux versions, avec un lien vers leur comparaison sur GitHub, et donne ce qu'il y a à lire dans l'ordre où N le suit, chaque ligne avec son état. Elle mène à la carte, et à la même fonction dans la version vue. Ce qui est retiré, et ce qui n'a changé que de nom ou de fichier, est replié à la suite. Les déclarations (classes, types, variables, macros) sont à part, repliées : un fichier engendré peut en changer des centaines d'un coup.

Tout marquer comme vu
:   remplace la version vue par la version ouverte. Le panneau offre aussitôt d'annuler.

Une version plus ancienne que la version vue n'est pas comparée : « depuis » n'aurait pas de sens. Le panneau le dit, et offre de la prendre comme version vue. C'est ainsi qu'on compare avec une version de son choix : l'ouvrir, la marquer comme vue, rouvrir la récente.

Quand Ariane elle-même a changé entre les deux lectures, le panneau le dit aussi : une différence peut venir de son lecteur.

Où une fonction a changé, et ce qu'il y avait avant, sont l'objet de la section suivante.

## Ce qu'il reste à relire

Mesuré le 24 décembre 2026, d'une version à l'autre :

```tsv
projet	écart	à lire	dont changées (commentaire à revoir)	nouvelles	recommentées	retirées	déclarations
Faust, depuis main	sept jours, du 16 au 23 décembre	237 fonctions sur 4 718	122 (49)	113	2	6	186
Ariane, depuis sa page	un commit, le premier de l'étape 2	59 fonctions et modules	46 (19)	13	0	0	15
Ariane, depuis sa page	un commit, le second de l'étape 2	173 fonctions et modules	24 (6)	149	0	2	7
```

Après sept jours de travail sur Faust, il y a donc à relire une fonction sur vingt. Dans le second commit d'Ariane, la page s'est mise à appeler le lecteur de TypeScript, écrit au commit d'avant : ses fonctions sont nouvelles parce qu'elles sont atteintes.

Le modèle prêt de Faust s'ouvre, comparaison comprise, en 0,7 s. Les empreintes se calculent par petits morceaux : la page n'est jamais tenue plus d'un dixième de seconde. La version vue pèse 0,9 Mo pour les 6 636 entités de Faust.

# Les lignes changées

Une carte dit que sa fonction a changé, mais pas où. Il faut la relire en entier, ou ouvrir l'ancienne dans un autre onglet et comparer à l'œil. Or, dans les 122 fonctions changées de Faust en sept jours, une ligne de code sur dix a changé, et la moitié de ces fonctions n'ont changé qu'à un endroit. Dans 38 d'entre elles, le premier endroit est au-delà de la quarantième ligne : la carte s'ouvre sans rien en montrer.

La page marque donc les lignes changées, y mène, et montre à la demande ce qu'il y avait avant.

## L'ancien texte

La page n'a que les empreintes de la version vue. Il lui en faut le texte.

```tsv
d'où il viendrait	ce que cela vaut
le navigateur le garde avec les empreintes	**retenu** : la même règle pour GitHub et pour le disque, sans réseau ni jeton. Pour Faust, 1,3 Mo compressés
GitHub, relu au commit vu	rien à garder, mais un dossier du disque n'a pas d'anciens textes, et la page ne sait pas où finit une fonction dans un fichier qu'elle n'a pas analysé
les modèles déjà calculés	ils sont dans le navigateur, mais les cinq derniers seulement : la version vue peut avoir disparu
```

**Tout marquer comme vu** garde donc aussi le texte de chaque entité atteinte, avec son commentaire ; en TypeScript et en JavaScript, avec les marques de l'analyseur, sans lesquelles on ne sait pas découper ce texte. Il remplace celui de la version vue précédente, et s'efface avec le projet. Il n'est ni dans la sauvegarde ni dans un lien.

Les textes sont rangés à part des empreintes, et lus à la première carte changée qu'on ouvre : la comparaison de deux versions n'en a pas besoin. Dans Chromium, ceux de Faust se compriment en 0,16 s et se relisent en 0,05 s.

Une version vue gardée sans texte, par exemple avant la construction de cette section, a encore ses changements signalés ; le panneau dit pourquoi les lignes ne le sont pas. Rouvrir cette version, au même commit, la complète, et le lecteur n'a rien à faire. Un texte gardé n'est montré que si ses empreintes sont bien celles de la version vue.

## Ce qui a changé dans un texte

Un texte est une suite de lignes. Pour une ligne $\ell$, $k(\ell)$ est la suite de ses lexèmes, ceux dont l'empreinte du corps est le condensé : sans les commentaires, et avec une marque à la place du nom de la fonction elle-même. Un lexème écrit sur plusieurs lignes est coupé à chaque fin de ligne. Une **ligne de code** est une ligne qui a au moins un lexème.

::: definition [Lignes gardées, endroits]
Soient f une fonction de la version vue et g la même dans la version ouverte, avec $h(f) \neq h(g)$. On prend une plus longue sous-suite commune à leurs lignes de code, deux lignes étant égales si elles ont les mêmes lexèmes. Les lignes de cette sous-suite sont **gardées**.

Avant la première ligne gardée, entre deux qui se suivent, et après la dernière, il reste un groupe F de lignes de f et un groupe G de lignes de g, qui peuvent être vides. Ils forment un **endroit** si leurs suites de lexèmes diffèrent. Les lignes de G y sont **changées**, celles de F y sont **anciennes**.
:::

::: definition [Lexèmes nouveaux]
Dans un endroit, on prend une plus longue sous-suite commune aux lexèmes de F et à ceux de G. Les lexèmes de G qui n'y sont pas sont **nouveaux**.
:::

::: proposition
Si l'on remplace, dans g, les lignes changées de chaque endroit par ses anciennes lignes, on obtient les lexèmes de f, dans l'ordre.
:::

::: proof
Les lignes gardées ont les mêmes lexèmes des deux côtés, et dans le même ordre. Entre elles, un groupe F et un groupe G qui ne forment pas un endroit ont, par définition, la même suite de lexèmes ; les autres sont remplacés.
:::

Rien n'est donc caché : ce qui n'est pas marqué est identique. Une fonction changée a au moins un endroit, puisque sans endroit les deux corps auraient les mêmes lexèmes, donc la même empreinte.

La mise en page
:   ne compte pas. Une instruction coupée autrement donne deux groupes de même suite de lexèmes : ce n'est pas un endroit.

Les commentaires
:   sont comparés à part, si $c(f) \neq c(g)$, par la même définition où les mots remplacent les lexèmes. Les lignes de code gardées séparent en plus un endroit du suivant : deux commentaires éloignés, l'un changé et l'autre ôté, font deux endroits. Un commentaire coupé en d'autres lignes n'en fait aucun. Une ligne peut avoir changé par son code, par son commentaire, ou par les deux. Entre les deux versions de Faust, 64 des 122 fonctions changées le sont aussi par un commentaire.

Un bloc déplacé dans la fonction
:   est marqué deux fois : ôté à un endroit, nouveau à l'autre.

Un texte démesuré
:   n'est pas aligné. Au-delà de seize millions de paires de lignes à comparer (4 000 sur 4 000, une fois mis à part ce qui commence et ce qui finit les deux textes), le milieu forme un seul endroit. La proposition tient encore, mais l'endroit est plus grand qu'il ne faudrait. Aucun texte de Faust n'en approche.

Pourquoi d'abord les lignes
:   Comparer directement les lexèmes apparierait des parenthèses et des points-virgules de lignes sans rapport. Sur Faust, cela marque 55 lignes de plus, et prend plus de dix fois plus de temps.

Pourquoi pas les différences de git
:   Sur Faust, que clang-format met en page, elles marquent autant de lignes (1 682, commentaires compris). Mais elles marquent aussi une mise en page refaite ou une fonction renommée, et ne séparent pas le code de ses commentaires. Et la page n'a pas git.

## Ce que montre la carte

Voici `StepSignalPrefix::transformation`, l'une des 122, avec l'ancien texte montré. Un trait marque les lignes changées, un « − » les anciennes.

```text
  280       virtual Tree transformation(Tree sig)
  281       {
    −           Tree x, y;
    −           if (isSigPrefix(sig, x, y)) {
    −               return sigPrefix(self(x), sigDelay1(self(y)));
  282  ▌        Tree clk, x, y;
  283  ▌        if (isSigPrefix(sig, clk, x, y)) {
  284  ▌            Tree x2 = self(x);
  285  ▌            Tree y2 = sigDelay1(clk, self(y));
  286  ▌            return sigPrefix(clk, x2, y2);
  287           } else {
```

Les lignes changées
:   portent un trait entre leur numéro et leur texte, de la couleur de la pastille « changée ». Leurs lexèmes nouveaux ont un fond pâle : à la ligne 283, `clk` et sa virgule. Si un endroit n'a plus aucune ligne, une encoche devant la ligne qui suit dit qu'il y avait là quelque chose.

La bande
:   dit combien il y a d'endroits : « changée · 3 endroits ». Sur la carte, ce qui touche des lignes voisines fait un seul endroit, code et commentaires ensemble ; en bulles, un commentaire est à la ligne qui le porte.

Les commentaires changés
:   sont marqués de même. En bulles, c'est le signe ❝ de la ligne qui prend cette couleur, et les mots nouveaux ont un fond pâle dans la bulle. Le commentaire de tête, toujours visible, n'est pas compté parmi les endroits ; il porte le même trait, et s'il est replié sur ce qui a changé, son bouton le dit. S'il a été ôté, la carte le dit à sa place.

L'ancien texte (A)
:   montre ou cache les anciennes lignes, au-dessus de chaque endroit, dans toutes les cartes changées. Ce qui n'y est plus est barré. L'ancien commentaire de tête vient sous le nouveau. À l'ouverture, l'ancien texte est caché. La ligne lue reste à sa hauteur quand il paraît. Les anciennes lignes n'ont ni numéro ni lien : leurs noms sont ceux d'une autre version. ↑ et ↓ passent par-dessus, et on ne peut pas les annoter.

L'endroit suivant (E, Maj+E)
:   mène d'un endroit à l'autre dans la carte au front, commentaires compris, dans l'ordre du texte. La bande dit alors « endroit 2 sur 3 ». Après le dernier, la page dit que N mène au changement suivant ; dans une carte sans endroit, elle dit pourquoi il n'y en a pas.

N
:   et le panneau ouvrent une fonction changée à son premier endroit, et non à sa première ligne. Une carte ouverte en suivant un appel s'ouvre comme d'habitude : on y vient pour lire la fonction, et non ce qui y a changé.

Une fonction nouvelle n'a pas de lignes marquées, puisque toutes le seraient. Une fonction recommentée n'a que ses commentaires marqués. Les déclarations suivent les mêmes règles.

## Mesuré sur Faust

Le 25 décembre 2026, avec le code de la page, sur les deux versions de Faust du 16 et du 23 décembre :

```tsv
mesure	fonctions changées	déclarations changées
combien	122	154
leurs lignes de code	14 800	8 182
dont changées	1 491	1 490
anciennes lignes	664	1 188
endroits	634	298
endroits par texte : médiane, neuvième décile, maximum	1, 8 et 239	1, 4 et 16
un seul endroit	63	120
premier endroit au-delà de la quarantième ligne	38	23
tous les endroits dans une fenêtre de 40 lignes	96	134
```

La proposition a été vérifiée sur les 276 textes. Les 239 endroits sont dans `FAUSTparse`, que bison engendre ; `FAUSTlex`, que flex engendre, en a 31. Parmi les fonctions écrites à la main, la plus touchée, `realPropagate`, en a 27. Une carte n'est comparée que lorsqu'on l'ouvre. Dans Chromium, ouvrir `realPropagate` ou `FAUSTlex` avec ses marques tient la page moins d'un dixième de seconde ; `FAUSTparse`, un quart de seconde.

Il restera à lire en entier les 113 fonctions nouvelles : cette section n'y change rien.

# Ce qui est gardé

Tout est dans le navigateur, sous le nom `ariane`. Effacer un projet de Récents efface ce qui le concerne.

```tsv
quoi	où	combien de temps
les projets récents, leurs réglages, leur dernière table	localStorage	jusqu'à effacement
le zoom	localStorage	le même pour tous les projets
les annotations	IndexedDB, dans une base à part	jusqu'à effacement du projet, et dans la sauvegarde que le lecteur fait
les empreintes de la version vue, par réglages	IndexedDB, avec les annotations	jusqu'à la suivante, ou jusqu'à effacement du projet ; elles ne sont pas dans la sauvegarde
les textes de la version vue, par réglages	IndexedDB, avec les annotations, compressés	comme ses empreintes
les dossiers du disque retenus (Chrome, Edge)	IndexedDB	jusqu'à effacement ; le navigateur redemande l'accès
les modèles déjà calculés, par version	IndexedDB	les cinq dernières versions de chaque projet
les réponses du lecteur C++, par morceaux	IndexedDB	tant qu'une unité gardée s'en sert
un jeton de lecture pour un dépôt privé	localStorage	jusqu'à effacement
```

La place ne manque pas : Chrome et Safari accordent à un site jusqu'à 60 % du disque, Firefox 10 % ou 10 Go. Mais ces données peuvent disparaître. Safari les efface après sept jours d'utilisation du navigateur sans visite du site. La page demande donc qu'elles soient conservées (`navigator.storage.persist()`), sans que ce soit garanti. Rien de ce qui est ici n'est nécessaire : ce qui manque est recalculé, sauf les annotations, qu'on peut sauvegarder, et le choix de la version vue, qu'on refait en ouvrant cette version.

## Le même commit

Un commit ne change jamais. Le modèle d'une version est gardé sous une clé qui dit tout ce dont il dépend : le projet, le commit, les réglages, la version du lecteur et l'empreinte des règles qui font un modèle. Le même projet au même commit se rouvre donc sans rien relire, et sans le réseau.

Un dossier du disque n'a pas de commit. Sa version est l'empreinte de l'ensemble de ses fichiers.

## Un autre commit

Le plan d'un commit antérieur sert au suivant, mais on ne lui applique pas de différences de texte. Un changement d'une ligne dans un en-tête peut modifier ce que désigne un nom ailleurs, et seul clang peut le dire. On relit donc les unités touchées, en entier, et on garde la réponse des autres.

Reste à dire quand une unité est touchée. Une unité est lue par clang fichier après fichier, et ce qu'il y trouve ne dépend que de quatre choses : le texte de chaque fichier, l'endroit où mène chacun de ses `#include`, les options que ce texte nomme, et le lecteur lui-même.

::: definition [Empreinte d'un fichier dans une version]
L'**empreinte** $\varphi_V(f)$ d'un fichier f dans une version V est le condensé de trois choses : le condensé de son contenu, celui que git lui donne ; la liste de ses `#include`, chacun avec le fichier du projet auquel il mène dans V, ou aucun (si son nom est une macro, ceux auxquels mènent les textes de cette macro) ; les options choisies que son texte nomme, avec leur valeur.
:::

::: definition [Unité intacte]
Soit L(u) la liste des fichiers du projet que clang a lus pour l'unité u dans la version V, u comprise. L'unité u est **intacte** dans une version W si $\varphi_W(f) = \varphi_V(f)$ pour tout f de L(u), si sa langue et sa norme sont les mêmes, et si le lecteur est le même.
:::

::: proposition
Le lecteur donne la même réponse pour une unité intacte.
:::

::: proof
clang est déterministe : à textes et options égaux, il fait la même chose. Il commence par le fichier de u, qui est dans L(u). Tant qu'il n'a lu que des fichiers de L(u), dont l'empreinte n'a pas changé, il est dans le même état dans V et dans W, et le prochain `#include` mène au même fichier, qui est encore dans L(u), ou à un en-tête du système, fourni par le lecteur. Il lit donc les mêmes textes jusqu'au bout.
:::

La définition couvre les cas qu'une simple liste de fichiers modifiés oublierait : un en-tête ajouté qui en cache un autre du même nom, un dossier d'en-têtes devenu nécessaire, une option cochée. Cocher `OCPP_BUILD` ne fait relire que les unités dont un fichier le nomme.

Les 196 derniers commits de Faust qui touchent `compiler/`, du 30 novembre au 16 décembre 2026, disent ce que cela économise :

```tsv
écart entre les deux versions	unités à relire sur 261, en médiane
un commit	3 (26 en moyenne)
5 commits	111
20 commits, soit quatre jours	128
150 commits	255
```

Ces nombres sont estimés avec les dépendances du dernier commit. L'économie est grande d'un commit au suivant, et faible au-delà de quelques jours : les unités à relire sont alors les plus longues. Après quatre jours, relire ce qui a changé prend les trois quarts du temps d'une lecture complète (34 s au lieu de 45, mesuré sur une unité de Faust sur cinq).

Une règle plus fine ne vaut pas sa complication : ignorer les commentaires et les corps de fonctions modifiés dans les en-têtes de `compiler/` ne ferait baisser la moyenne que de trois unités.

## La réserve

La réponse du lecteur pour une unité parle de tous les fichiers du projet qu'il a traversés. Celles de deux unités qui lisent le même en-tête disent de lui, le plus souvent, exactement la même chose. La réponse est donc découpée en **morceaux** : ce qu'une unité dit d'un fichier. Chaque morceau est rangé sous le condensé de son contenu, une seule fois. Pour chaque unité, on garde la liste des fichiers lus avec leur empreinte, et celle de ses morceaux.

Pour Faust, les réponses entières pèsent 38 Mo compressés, les morceaux 4,5 Mo. Une nouvelle version n'ajoute que ses morceaux nouveaux.

Il n'y a pas de commit de départ à choisir. Une unité est cherchée par ses empreintes, et non par sa parenté : revenir à une version ancienne, changer de branche, ou lire sur le disque ce qu'on a déjà lu sur GitHub réutilise tout ce qui est commun. Comme GitHub donne le condensé de chaque fichier avec la liste des fichiers, la page sait ce qui a changé avant de rien télécharger.

TypeScript n'a pas besoin de tout cela : les projets mesurés se relisent en quatre secondes.

# La sûreté

Deux risques sont propres à cette application. Elle affiche le code de n'importe qui. Et elle partagerait l'origine `orlarey.github.io` avec faustcode et faustmodular, dont les jetons de publication sont gardés dans le `localStorage` de cette origine : un script glissé dans un projet et exécuté par Ariane pourrait les lire.

- Le texte d'un projet n'entre dans la page que par `textContent`. C'est déjà le cas : ni la table ni l'ancienne page n'utilisent `innerHTML`.
- La page porte une politique de contenu (CSP), écrite dans une balise `<meta>`, qui n'autorise que ses propres scripts et le code WebAssembly (`'wasm-unsafe-eval'`), et des requêtes que vers elle-même, `api.github.com` et `raw.githubusercontent.com`. Le navigateur fait ainsi respecter lui-même le deuxième principe.
- L'analyseur lit le code sans l'exécuter. Les réglages d'un projet (`ariane.json`) et les modèles ouverts sont vérifiés avant usage.
- Ariane ne lit pas les jetons des autres applications. Le sien ne sert qu'à lire (*Contents: read*), et un seul dépôt.

# La mise en ligne

L'application est publiée par GitHub Pages à chaque commit de `main` et chaque nuit, après les juges (`.github/workflows/publier.yml`). L'échec d'un juge arrête la publication. La version et la date sont dans Aide. Tant que le dépôt est privé, l'action ne fait rien, sauf si on la lance à la main ; elle passe alors les juges et prépare les modèles, sans rien publier. Lancée ainsi les 23 et 24 décembre 2026, elle a passé tous les juges et préparé le modèle de deux commits de Faust, en 13 et 19 minutes. **En ligne depuis le 24 décembre 2026**, à `https://orlarey.github.io/ariane/`. Essayé dans Chromium sur le site publié : le modèle prêt de Faust s'ouvre en une seconde, tinyxml2 se lit depuis le disque en trois, un lien rouvre la même pile dans un navigateur neuf, et la page ne demande rien à une autre adresse. L'ouverture d'un dépôt par GitHub n'y a pas encore été essayée.

La page autonome, avec un modèle inclus, reste possible : c'est le moyen d'envoyer un projet à quelqu'un sans rien publier.

Avec un compte gratuit, GitHub Pages demande un dépôt public. **Décidé le 23 décembre 2026** : le dépôt d'Ariane devient public quand l'application est utilisable, c'est-à-dire à la fin de l'étape 1. **Fait le 24 décembre 2026**, par Yann Orlarey, qui a aussi choisi « GitHub Actions » comme source dans les réglages de Pages, après trois vérifications :

- **La licence.** Ariane est sous AGPL 3 ou suivante, comme markpage : le fichier `LICENSE` le dit, et l'aide et la page vide mènent à la licence et au code source. **Fait** (24 décembre 2026). Celle de TypeScript (Apache 2.0) est à côté de sa copie, dans `web/vendor/licences/`. Celles de clang et des en-têtes fournis avec le lecteur C++ sont dans `web/cxx/licences/` : les en-têtes de la bibliothèque standard sont sous GPL et LGPL, redistribués tels quels avec leurs notices (`web/cxx/PROVENANCE.md`). **Fait.**
- **Les renvois.** La spécification de référence renvoyait à des notes d'un dépôt privé : un lecteur extérieur n'y aurait rien trouvé. Ce qui est nécessaire est repris dans le texte. **Fait.**
- **L'historique.** Il devient public en entier. Relevé le 23 décembre 2026 : ni jeton, ni mot de passe, ni fichier de source ou modèle de Faust ; une adresse personnelle dans l'auteur d'un commit, la même que dans l'historique public de faustcode et de faustmodular.

# Les juges

```tsv
règle	juge
le lecteur C++	tests/reader.py : sur Faust, ninja et tinyxml2, il donne exactement les faits de l'extraction en Python, avec les mêmes commandes
les branches non compilées	tests/reader.py et tests/test_reader.py : les mêmes dans les deux lecteurs, dont celles que deux unités gardent chacune à leur tour ; tests/model.py : les mêmes conditions ; tests/pile.js : sur chaque carte lue, ces lignes et elles seules sont grises, et aucune n'a de lien ; tests/app.js settings : le bouton mène à l'option, et l'option cochée les rend au texte
les bibliothèques absentes	tests/test_reader.py : dans un fichier dont le premier en-tête est introuvable, tous les autres noms ont leur lien ; un en-tête lu d'abord par une unité fautive, puis par une autre sans erreur ; un en-tête qu'aucune ne lit sans erreur. tests/commands.mjs : la réunion des unités est la même dans tous les ordres
la relecture partielle	tests/test_reader.py, et reader/read.mjs --keep sur un vrai projet : entre deux commits de Faust, l'index fait des réponses gardées et des unités relues est égal, fait pour fait, à celui d'une lecture complète ; de même après une option cochée, un en-tête ajouté qui en cache un autre, un fichier retiré
les commandes devinées	tests/guessed.py : comparées à celles de CMake sur les mêmes projets, aucune unité oubliée, et moins de 1 % des noms perdus sans aucun réglage
la lecture dans la page	tests/reader.js : dans Chromium, sous la politique de contenu de l'application, aucune unité perdue et aucune requête ailleurs
les liens de TypeScript	tests/liens-ts.mjs : pour chaque identificateur de chaque fichier, le service de langage de TypeScript (celui des éditeurs, « aller à la définition ») donne la même définition que l'index ; l'écart est nul sur les quatre applications, soit 204 029 identificateurs. Les différences admises (un relais, une bibliothèque absente, une étiquette de boucle…) sont décrites en tête du juge, et comptées
les entités et les pas	tests/ts.mjs : un petit projet (tests/projet-ts) dont tous les faits, relus un par un, sont dans tests/projet-ts.txt ; chaque règle y a un cas, et chaque cas ambigu ses candidats
la fermeture	tests/couverture.mjs : faustcode, puis Ariane, s'exécutent dans Chromium, utilisés au hasard, et le moteur dit quelles fonctions ont tourné. Dans faustcode, 545 en 200 gestes : 510 sont dans la tranche, 25 ne sont appelées que par une bibliothèque écartée (vérifié en la lisant aussi), 10 le sont sur un objet sans type. Dans Ariane, de 415 à 467 selon le passage, toutes dans la tranche. Les workers ne sont pas mesurés
le choix du langage et des départs	tests/app.js typescript : les pages d'abord ; le modèle est celui de l'outil ; un projet de deux langages ; le même depuis le disque ; un projet hostile
une seule lecture	tests/app.js disk : les mêmes fichiers, lus depuis GitHub et depuis le disque, donnent le même modèle
le scénario	tests/app.js scenario : l'adresse nue montre la page vide ; une branche devient un commit dans l'adresse ; Ouvrir laisse la table en place ; la page rechargée est la même, le stockage gardé ou effacé
les liens partagés	tests/app.js links : pour chaque entité, et pour des piles tirées au hasard, le lien fabriqué puis ouvert dans un navigateur neuf donne la même pile
le zoom	tests/app.js zoom : à 50, 100 et 200 %, une carte se déplace sous la souris et un lien s'ouvre là où l'on clique
la comparaison	tests/app.js since : un changement de chaque sorte est planté entre deux versions (ajout, retrait, renommage, déplacement, paramètre, corps, commentaire, espaces) ; la page montre exactement ceux-là, depuis GitHub et depuis le disque, en C++ et en TypeScript. tests/since.js : les règles une par une, et la définition vérifiée sur 4 000 paires de versions tirées au hasard. tests/since.py : 400 changements plantés dans le modèle de Faust, trois fois ; entre deux vraies versions, la même comparaison écrite à part en Python donne les mêmes états, et les textes concordent
les lignes changées	tests/since.js : la proposition, sur des textes modifiés au hasard ; une mise en page refaite ne marque rien. tests/since.py : une ligne de code ou de commentaire plantée, changée ou ôtée dans près de 400 fonctions de Faust, et la page marque celle-là et elle seule ; entre deux vraies versions, une seconde écriture en Python retrouve l'ancien code, et des sous-suites aussi longues. tests/app.js lines : les marques, A, E et N dans la page, en C++ et en TypeScript, depuis GitHub et depuis le disque ; une version vue sans texte, puis complétée ; un texte qui n'est pas celui qu'on a comparé. tests/app.js hostile : un ancien texte fait de HTML
le réseau	tests/app.js, toutes les parties : les requêtes sont relevées ; aucune ne va ailleurs qu'au site et au projet demandé
le texte hostile	tests/app.js hostile : un projet dont les noms, les commentaires et les fichiers contiennent du HTML et du JavaScript ; rien ne s'exécute, et aucun élément n'est créé
le modèle calculé dans la page	tests/model.py : pour chaque fonction de Faust, ninja et tinyxml2, le même texte, les mêmes pas et les mêmes noms que codemodel.py
la lecture à mesure	tests/app.js progress : qui se promène pendant la lecture garde sa table ; la première carte vient tôt
les réglages	tests/app.js settings : ceux d'ariane.json, ceux de la page, une option qui ne fait relire que ce qu'elle touche
les annotations	tests/notes.js, tests/prints.py, tests/app.js annotate, review et before : voir RELIRE-LE-CODE ; tests/prints-ts.mjs : en TypeScript, les lexèmes sont ceux de l'analyseur, et les empreintes de la page en découlent, sur les quatre applications
le dépôt privé et les refus	tests/app.js private : un jeton demandé, la limite de GitHub, un fichier coupé
la table	tests/pile.js, sans aucun nom de Faust, sur trois modèles de C++ (Faust, ninja, tinyxml2) et trois de TypeScript et JavaScript (markpage, faustmodular, faustcode). Sur Ariane, seulement la recherche et les cartes voisines : une de ses fonctions a plus de 3 000 lignes, et le parcours de toutes ses touches ne finit pas
les modèles prêts	tests/app.js ready : le modèle de l'outil est celui de la page, octet pour octet ; il s'ouvre sans une requête à GitHub ; absent ou abîmé, le projet est lu. tests/test_ready.py : ce qui est fait n'est pas refait, les derniers sont gardés, un projet qui échoue n'arrête pas les autres
la rapidité	le modèle prêt de Faust s'affiche en moins de 3 s ; en lisant Faust dans la page, la première carte s'ouvre en moins de 15 s ; markpage est lu en moins de 10 s, réception comprise (4,0 s, sans le réseau)
```

Les juges actuels restent, dont celui des liens en C++.

## Les navigateurs

Les juges de la page (`tests/app.js`, `tests/pile.js`, `tests/reader.js`) se passent dans trois navigateurs, choisis par la variable `BROWSER` : `chromium`, `firefox`, celui que distribue Mozilla, et `webkit`, le moteur de Safari dans sa version pour Linux. L'action de publication ne les passe que dans Chromium.

Le premier passage, le 23 décembre 2026, a trouvé trois défauts que Chromium cachait :

- dans Firefox, un worker qui en crée un autre n'a parfois jamais la main en retour, et la lecture ne finit pas. C'est donc la page qui crée les workers de lecture ; elle les prête à celui du projet ;
- dans le moteur de Safari, le texte des bandes et des marges se sélectionnait quand on déplaçait une carte : la règle de style y demande un préfixe ;
- dans ce moteur encore, glisser sur les numéros pour choisir des lignes sélectionnait aussi leur texte.

Deux choses ne sont pas jugées. Safari lui-même : ce qu'Apple ajoute au moteur (ses menus, sa gestion du stockage) ne se voit que sur un Mac. Et, hors de Chromium, le choix d'un dossier dans la fenêtre du système : le juge donne directement les fichiers à la page.

# Le plan

Chaque étape est mise en ligne et sert sans les suivantes. [RELIRE-LE-CODE](RELIRE-LE-CODE.md) place les annotations et le tirage au sort entre l'étape 1 et l'étape 2 ; les empreintes de l'étape 3 y sont faites, avec les annotations.

## Étape 1 — L'application et le C++

- **D'abord le lecteur C++ en WebAssembly**, seul point incertain. C'est fait (23 décembre 2026) : il lit Faust, ninja et tinyxml2 dans la page, et ses juges passent.
- La page de l'application : la page vide (GitHub, récents, dossier du disque, fichier de modèle), en-tête, aide, zoom et plein écran, marques et liste, liens. **Construite** (23 décembre 2026).
- Les commandes devinées, la liste des options à cocher, la lecture à mesure, la réserve et la relecture partielle. **Construites**, avec les branches non compilées, grises.
- Les défauts trouvés par l'essai du 22 décembre. **Corrigés** : trois liens manquants dans ninja ; dans tinyxml2, l'arrêt invisible sur la classe d'un destructeur appelé (`node->~XMLNode()`) ; `tests/pile.js` ne nomme plus rien de Faust et passe sur Faust, ninja et tinyxml2. Chacune de ses parties demande de quelques secondes à deux minutes, avec des parcours au hasard de 250 pas.
- La politique de contenu, les juges du réseau et du texte hostile. **Faits.**
- Un modèle prêt pour Faust, et l'action qui le refait. **Construits.**
- L'essai dans Firefox et dans le moteur de Safari. **Fait** : trois défauts trouvés et corrigés.
- À la fin : les trois vérifications, le dépôt rendu public, la première mise en ligne. **Faits** (24 décembre 2026).

C'est fini quand, sur un ordinateur qui n'a rien d'installé, on ouvre l'adresse, on choisit un dossier C++ du disque ou un dépôt de GitHub, on l'explore, et le lien envoyé à quelqu'un lui montre la même pile.

## Étape 2 — TypeScript et JavaScript

- L'analyse dans un worker, avec les règles de cette spécification. **Construite** (24 décembre 2026).
- Les juges des liens et de la fermeture. **Faits.** Celui de la fermeture a d'abord trouvé 35 fonctions exécutées hors de la tranche, toutes expliquées depuis ; celui de la table, un module qui s'ouvrait sur une ligne masquée, et celui des empreintes, un texte replié mal coupé. Les deux sont corrigés.

C'est fini quand markpage, faustcode, faustmodular et Ariane elle-même s'ouvrent par leur nom, et que les juges passent sur les quatre. Les juges passent, sauf pour la table sur Ariane, jugée en partie. L'ouverture par leur nom, depuis GitHub, reste à essayer sur le site publié.

## Étape 3 — Depuis ma dernière visite

- La version vue, les états, N et Maj+N, le panneau. **Construits** (24 décembre 2026).
- Le juge de la comparaison. **Fait**, avec une seconde écriture de la définition en Python.

C'est fini quand, après une nuit de travail sur Faust, on ouvre Ariane et on ne lit que ce qui a changé.

## Étape 4 — Les lignes changées

- Le texte de la version vue, gardé et complété. **Construit** (25 décembre 2026).
- Les lignes, les endroits et les lexèmes nouveaux, avec leur juge. **Construits**, avec une seconde écriture de la définition en Python.
- Les marques de la carte, A, E, et N qui ouvre au premier endroit. **Construits.**

C'est fini quand on relit les 122 fonctions changées de Faust sans ouvrir une seule fois l'ancienne dans un autre onglet.

L'exécution et les options, étapes 3 et 6 du plan de la spécification de référence, viennent après et ne dépendent pas de celles-ci.

# Hors périmètre

- **Modifier le code.** Ariane lit ; un éditeur écrit.
- **Les autres langages** (Rust, Python, Faust). Le modèle n'en exclut aucun, mais chacun demande un analyseur qui résout les noms et tient dans la page. Un analyseur de syntaxe seul ne suffit pas : il faudrait deviner.
- **Les fichiers `.vue` et `.svelte`**, le CSS, et le HTML hors de ses scripts, attributs `onclick` compris.
- **Le travail à plusieurs** : partager ses annotations passe par une sauvegarde.
- **Le téléphone** : la page s'y ouvre, mais la table demande un clavier et de la place.
- **Les très gros projets.** Rien n'a été mesuré au-delà de Faust (272 unités C++) et de markpage (142 fichiers TypeScript).

# Les décisions à prendre

```tsv
question	proposition	pourquoi
Quelle licence ?	AGPL 3 ou suivante, comme markpage (décidé le 24 décembre 2026)	une version modifiée, distribuée ou mise en ligne, doit publier son code ; la première proposition était MIT, comme faustcode
Quelle adresse ?	orlarey.github.io/ariane	la même que les autres, sans rien à payer. Un domaine à elle isolerait Ariane des jetons de faustcode et de faustmodular ; la politique de contenu réduit ce risque sans le supprimer
Quels modèles prêts ?	Faust, branche master-dev-efficiency, et ninja comme exemple	la branche est publique ; les autres projets se lisent dans la page
Quelle langue pour l'interface ?	le français, avec tous les textes dans un seul fichier	l'anglais s'ajoutera sans toucher au code ; les autres applications sont en anglais ou dans les deux langues
Où prendre l'ancien texte ?	le garder dans le navigateur, avec les empreintes	la seule façon qui serve aussi pour un dossier du disque
Quelle touche mène d'un endroit à l'autre ?	E, et N reste de fonction en fonction	si N s'arrêtait à chaque endroit, il faudrait 634 frappes au lieu de 122 pour passer sur les fonctions changées de Faust
L'ancien texte est-il montré dès l'ouverture ?	non, A le montre	on lit le programme tel qu'il est ; ce qu'il était explique, quand on en a besoin
Que faire de l'ancienne page ?	la garder dans maquettes/deroule/	elle seule montre les temps de -time
```

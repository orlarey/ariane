---
title: Relire le code
subtitle: spécification v0, pour discussion, des annotations posées en lisant et du tirage au sort de points de contrôle
author: Yann Orlarey
organization: EMERAUDE (GRAME/INRIA/INSA)
date: 23 décembre 2026
document-style: note-a4
language: fr
---

::: toc+
- **Le but** — noter ce qu'on pense en lisant, et savoir ce que valent quelques lectures.
- **Les principes** — cinq règles.
- **L'annotation** — trois remarques, un verdict.
  - **Ce qu'elle retient** — de quoi retrouver le code, et savoir s'il a changé.
  - **À revoir** — quand le texte n'est plus celui qu'on a lu.
  - **Les lignes citées** — les retrouver dans une autre version.
- **Poser sans s'interrompre** — deux touches.
- **La vie d'une annotation** — qui peut faire quoi.
- **L'aller-retour avec la session** — quatre lots, un fichier, une réponse par annotation.
  - **Les quatre lots** — chacun a sa consigne et son juge.
  - **Le fichier** — ce qui part, ce qui revient.
  - **Au retour** — la page vérifie ce qui peut l'être.
- **Le tirage au sort** — des points de contrôle qu'on n'a pas choisis.
  - **La population** — ce parmi quoi on tire.
  - **Tirer** — reproductible, et imprévisible pour l'auteur du code.
  - **Lire un tirage** — dans l'ordre, sans remplacer.
  - **Le bilan** — des nombres, et ce qu'ils permettent de dire.
  - **Tirer des lignes** — en option, pour les longues fonctions.
- **Ce qui est gardé** — les annotations ne se recalculent pas.
- **Les juges** — chaque règle a le sien.
- **Le plan** — trois livraisons.
- **Hors périmètre**
- **Les décisions à prendre**
:::

# Le but

On lit le compilateur sur la table à cartes. Dans la première page, une seule chose pouvait être notée en passant : « il manque un commentaire » (C), dans une liste qu'on exporte (L). Cette note étend les marques à tout ce qu'un lecteur peut avoir à dire d'une fonction, y compris qu'il l'a comprise.

Elle répond aussi à une autre question. Une session écrit plus de code qu'on ne peut en lire. Que valent les fonctions qu'on n'a pas lues ? On en **tire quelques-unes au sort**, on les lit vraiment, et on en déduit ce qu'on peut dire des autres.

Les deux vont ensemble : le bilan d'un tirage se calcule sur les annotations posées pendant sa lecture.

Cette note complète [VOIR-CE-QUE-FAIT-LE-COMPILATEUR](VOIR-CE-QUE-FAIT-LE-COMPILATEUR.md), dont elle étend la partie « Les commentaires à écrire », et [L-APPLICATION-WEB](L-APPLICATION-WEB.md), dont elle utilise les empreintes.

# Les principes

- **Poser une annotation n'interrompt pas la lecture.** La carte, la ligne lue, le défilement et le parcours ne bougent pas.
- **Une annotation porte sur un texte précis.** Quand ce texte change, elle le dit. Elle ne vaut jamais en silence pour un code qu'on n'a pas lu.
- **Seul le lecteur ferme une annotation**, devant la carte. Une session répond ; elle ne décide pas que c'est réglé.
- **Ce qui n'a pas été lu est dit.** Une fonction passée, un verdict absent, une réponse illisible apparaissent comme tels, et comptent dans le bilan.
- **L'outil n'utilise toujours pas d'IA.** Il compare des textes et compte. Les jugements sont ceux du lecteur.

# L'annotation

Le lecteur dispose de cinq genres, numérotés de 1 à 5 :

```tsv
touche	genre	ce que le lecteur dit
1	commentaire	le commentaire manque, ou n'est pas clair
2	code	le code n'est pas clair
3	désaccord	le commentaire et le code ne disent pas la même chose, ou je soupçonne un défaut
4	compris	j'ai lu et compris
5	pas compris	je ne comprends pas, et je ne sais pas dire si c'est le commentaire ou le code
```

Les trois premiers sont des **remarques**. Une fonction peut en avoir plusieurs, du même genre ou non. Les deux derniers sont un **verdict**, et une fonction n'en a qu'un : le dernier donné. Remarques et verdict sont indépendants. On peut avoir compris une fonction et trouver son commentaire mauvais ; c'est même le cas le plus utile, puisqu'on sait alors ce qu'il devrait dire.

« Manque » n'est pas « absent ». Ariane sait déjà quelles fonctions n'ont pas de commentaire : 2 854 des 4 494 fonctions atteintes depuis `main` dans Faust. La remarque dit que ce commentaire serait nécessaire.

```adt
Annotation ::= Annotation(cle, Cible, Contenu, note)
Cible      ::= Carte(Ancre)
             | Lignes(Ancre, debut, texte)          (* les lignes citées, telles quelles *)
Ancre      ::= Ancre(identifiant, nom, fichier, commit, h, c)
Contenu    ::= Remarque(Genre) | Verdict(Avis)
Genre      ::= Commentaire                     (* 1 *)
             | Code                            (* 2 *)
             | Desaccord                       (* 3 *)
Avis       ::= Compris                         (* 4 *)
             | PasCompris                      (* 5 *)
```

La note est libre et facultative. La clé est tirée au hasard, sur 64 bits. On n'en montre que le début, `A-7f3c`, autant de chiffres qu'il en faut pour la distinguer des autres : elle sert à parler de l'annotation dans un fichier.

Une annotation porte sur une fonction ou sur une déclaration : tout ce qui a une carte. Celles qui attendent quelque chose (les trois remarques, et « pas compris ») sont des **demandes**. « Compris » n'attend rien.

## Ce qu'elle retient

L'ancre dit quel texte a été lu : l'identifiant de l'entité, son nom et son fichier (pour un humain), le commit, et deux empreintes.

::: definition [Empreintes]
L'**empreinte du corps** h(f) est le condensé des lexèmes du texte de f, commentaires ôtés, dans l'ordre, sans le nom de f elle-même. L'**empreinte des commentaires** c(f) est le condensé du commentaire de f et de ceux qui sont écrits dans son texte, dans l'ordre, espaces réduits.
:::

- Remettre en page le code ne change ni h ni c.
- Les branches écartées par un `#if` sont comprises : la carte les montre, donc on les a lues.
- Le nom de f est ôté pour qu'un simple renommage laisse h inchangé.
- Un commentaire réécrit au milieu du corps change c. C'est nécessaire : une remarque peut porter sur lui.
- La fin d'une directive (`#if`, `#define`) est un lexème : la déplacer change le sens du texte.
- En TypeScript et en JavaScript, un texte seul ne dit pas toujours où commence un commentaire ou une expression régulière. Les lexèmes sont donc ceux de l'analyseur, dont le modèle garde les marques. Les lignes repliées d'un module n'y sont pas : elles sont le texte d'une autre carte.

Les deux empreintes se calculent dans la page, depuis les textes du modèle : un modèle déjà gardé, ou préparé d'avance, n'a pas à les contenir. Chacune a 53 bits. Sur les 8 002 corps différents de Faust, la probabilité que deux aient la même par accident est de l'ordre de 4·10⁻⁹. Les calculer pour toutes les entités de Faust (9 336 textes) prend 0,4 s ; la page ne le fait que pour les cartes annotées, sauf quand une entité a disparu.

La spécification de l'application prévoyait ces empreintes pour « Depuis ma dernière visite », avec des définitions moins précises ; elle prend celles-ci.

## À revoir

Soit a une annotation posée sur f, avec les empreintes $h_a$ et $c_a$, et V la version ouverte.

```math
\text{à revoir}(a, V) \iff
\begin{cases}
  h_V(f) \neq h_a \ \text{ ou } \ c_V(f) \neq c_a & \text{commentaire, désaccord, pas compris} \\
  h_V(f) \neq h_a & \text{code, compris}
\end{cases}
```

Un nouveau commentaire n'enlève rien à ce qu'on a compris du code. Mais il est la réponse attendue à « le commentaire n'est pas clair », et peut suffire à celui qui n'avait pas compris. L'empreinte du corps seule laisserait ces annotations muettes au moment où il faut les relire.

Une remarque à revoir peut être **toujours vraie** : le lecteur le dit (Maintenir), et elle prend les empreintes de la version ouverte. Pour « compris », il suffit de le redire.

« Compris » perd ainsi sa valeur dès que le corps change, et la carte le dit : « compris le 23 décembre, le code a changé depuis ». Combien de fois cela arrive-t-il ? Mesuré sur les 4 494 fonctions de Faust, entre le commit du 16 décembre 2026 et des commits antérieurs de `compiler/` :

```tsv
écart	fonctions dont le corps a changé, ou nouvelles
1 commit	5 (0,1 %)
5 commits	18 (0,4 %)
20 commits, soit quatre jours	51 (1,1 %)
150 commits, soit seize jours	482 (10,7 %)
```

Après seize jours de travail, neuf lectures sur dix valent donc encore.

Une entité disparue
:   Si une seule entité de la version ouverte a l'empreinte $h_a$, c'est la même, renommée ou déplacée : l'annotation la suit, et le dit. Sinon l'annotation est **sans objet**. Elle reste dans la liste, avec les lignes qu'elle citait, jusqu'à ce que le lecteur la ferme. La page n'a que le code atteint avec les réglages : elle dit « retiré, ou hors de ce que les réglages atteignent ». Tant que le projet n'est pas entièrement lu, elle dit « pas encore lue ».

Une limite
:   L'empreinte ne parle que du texte de f. Si une fonction que f appelle change de comportement, « compris » reste affiché sur f, et n'est signalé que sur l'appelée. La page ne prétend pas le contraire : elle dit « compris », et non « correct ».

## Les lignes citées

Une annotation sur des lignes garde leur texte et leur place dans le corps. Dans une autre version, on cherche la même suite de lignes, espaces réduits :

- trouvée une seule fois, l'annotation s'affiche là, même si les lignes ont bougé ;
- trouvée plusieurs fois, à la place la plus proche de l'ancienne ;
- pas trouvée, elle remonte en tête de la carte, avec le texte qu'elle citait.

Aucun numéro de ligne n'est utilisé pour la retrouver. « Compris » porte toujours sur toute la carte, même si des lignes étaient choisies.

# Poser sans s'interrompre

```tsv
geste	effet
C puis un chiffre	pose l'annotation sur la carte au front ; c'est fini
C, du texte, Entrée, puis un chiffre	la même, avec une note
V	commence à choisir des lignes à la ligne lue ; ↑ et ↓ étendent, C annote, Échap renonce
un clic sur un numéro, ou glisser dans la marge des numéros	choisit des lignes à la souris
C puis ↑ ou ↓	choisit une annotation déjà posée sur cette carte ; Entrée propose d'y ajouter une note, de la dire toujours vraie, de la fermer, de la rouvrir, de faire corriger le défaut conclu ou de la retirer
N et Maj+N	l'annotation suivante ou précédente de la liste en cours : à relire, puis à revoir, puis ouvertes ; C puis ↑ choisit d'abord celle où N a mené
L	la liste des annotations
T	le tirage au sort
```

C ouvre une barre posée sur le bas de la carte, sans rien déplacer : les cinq genres et leur chiffre. Un chiffre choisit et referme. Si l'on tape autre chose qu'un chiffre, c'est la note qui commence ; dans une note, les chiffres sont du texte. Un clic ailleurs referme la barre sans perdre la note commencée.

Les chiffres sont reconnus à la place de la touche, avec ou sans Maj : sur un clavier français, ils demandent Maj. Il en est de même pour le choix d'une méthode, de 1 à 9. La contrepartie : une note qui commence par un chiffre, ou par le « é » d'un clavier français, qui est sur la touche 2, demande Entrée d'abord.

Ce que la carte montre :

- dans sa bande, le verdict et le nombre de remarques, par genre ; « à revoir » en ambre ;
- dans la marge, un trait à côté des lignes annotées, de la couleur du genre ;
- au survol de l'un ou de l'autre, ou quand N y a mené, la note, et la réponse s'il y en a une.

N et Maj+N parcourent les annotations en attente. Tant qu'un tirage est en cours, ils parcourent ce tirage, et l'en-tête le dit ; suspendre ou clore le tirage les rend aux annotations.

La liste des annotations (L) range les demandes par état, dans l'ordre du déroulé : à relire, à revoir, ouvertes, sans objet ; puis, repliées, les fonctions comprises et les demandes fermées. ↑ ↓ et Entrée, ou un clic, mènent à la carte. Elle dit aussi combien de fonctions atteintes sont comprises, sur combien.

# La vie d'une annotation

Une annotation n'est jamais réécrite. Elle est la suite de ses **événements**, datés, et son état s'en déduit. On sait ainsi toujours qui a dit quoi, et deux copies d'une même annotation se réunissent sans rien perdre : on prend tous les événements.

```adt
Evenement ::= Poser | Noter(texte)
            | Repondre(Reponse)                (* le seul que la session puisse écrire *)
            | Fermer | Rouvrir(texte, Ancre) | Retirer
            | Corriger(texte, Ancre)           (* la conclusion est acceptée, le défaut est à corriger *)
            | Maintenir(Ancre)                 (* toujours vrai dans la version ouverte *)
            | Exporter(lot)                    (* écrit par la page, quand le fichier part *)
Reponse   ::= Fait(commit) | Conclu(Faute, texte) | Refuse(raison) | Question(texte)
Faute     ::= LeCommentaire | LeCode
            | Aucune                           (* les deux disent vrai *)
Etat      ::= Ouverte | Repondue(Reponse) | Fermee | Retiree
```

On écrit $a : s \to s'$ quand un événement fait passer la demande a de l'état s à l'état s'. Le lecteur a six règles, la session une seule.

```inference (Poser)
nouvelle(a)
---
a : \bot \to Ouverte
```

```inference (Répondre, par la session)
s \in \{ Ouverte, Repondue(r') \}; repond(a, r)
---
a : s \to Repondue(r)
```

```inference (Fermer, par le lecteur)
s \in \{ Ouverte, Repondue(r) \}; auFront(carte(a))
---
a : s \to Fermee
```

```inference (Rouvrir, par le lecteur)
s \in \{ Repondue(r), Fermee \}
---
a : s \to Ouverte
```

```inference (Retirer, par le lecteur)
a : Ouverte; \neg \mathsf{exportée}(a)
---
a : Ouverte \to Retiree
```

```inference (Maintenir, par le lecteur)
a : Ouverte; auFront(carte(a))
---
a : Ouverte \to Ouverte; ancre(a) := ancre_V(f)
```

```inference (Corriger, par le lecteur)
a : Repondue(Conclu(LeCode, t)); auFront(carte(a))
---
a : Repondue(Conclu(LeCode, t)) \to Ouverte; lot(a) := \mathsf{àCorriger}
```

Rouvrir et Corriger remplacent l'ancre de même. Noter et Exporter ne changent pas l'état : une annotation est exportée si elle a un événement Exporter. Un événement que l'état ne permet pas est gardé, et sans effet ; c'est ce qui permet de réunir deux copies sans choisir entre elles. L'ordre est celui des dates.

- **Fermer demande la carte.** On ferme depuis la carte de la fonction, ouverte au front, jamais depuis la liste. C'est ce qui donne un sens à « après relecture ». La seule exception est une annotation sans objet, qui n'a plus de carte.
- **Rouvrir** sert à dire « ce n'est pas ça » : la note ajoutée part avec le prochain export. Chaque réouverture, comme chaque demande de correction, commence un **tour** ; une réponse à un tour passé n'est pas prise.
- **La dernière réponse compte**, tant que le lecteur n'a ni fermé ni rouvert : une session peut corriger la sienne.
- **Corriger** n'est possible qu'après une conclusion « le code ». La demande garde sa clé et tout ce qui a été dit. Elle reste dans le lot « à corriger » jusqu'à ce que le lecteur la ferme. Si c'était un « pas compris », elle devient un « désaccord » : le lecteur sait maintenant qu'il y a un défaut, et donner un verdict à la carte ne ferme pas la demande.
- « Pas compris » se ferme en donnant l'autre verdict : 4. De même dans l'autre sens : donner un verdict ferme le précédent.
- **Retirer** ôte de la liste une annotation posée par erreur. Après un export, on ne retire plus, on ferme.
- Une réponse à une demande fermée ou retirée n'est pas appliquée ; la page le signale.

::: proposition
Quelle que soit la réponse d'une session, aucune demande n'est fermée par elle.
:::

::: proof
Seule la règle Fermer mène à Fermee. Un fichier de réponses ne peut produire que des événements Repondre, et la règle Répondre mène à Repondue.
:::

# L'aller-retour avec la session

Ariane n'écrit pas dans le dépôt du compilateur. Les demandes partent dans un fichier, une session de Claude Code ou de VS Code les traite, et le même fichier revient avec ses réponses.

```mermaid
flowchart LR
  T["la table"] -- "annoter" --> L["la liste"]
  L -- "exporter un lot" --> F["le fichier"]
  F --> S["la session"]
  S -- "commits" --> D["le dépôt"]
  S -- "répondre" --> R["le fichier complété"]
  R -- "déposer sur la page" --> T
  D -- "ouvrir la nouvelle version" --> T
```

## Les quatre lots

Corriger un commentaire, clarifier du code, chercher un défaut et le réparer sont quatre travaux. Les mêler dans un commit empêcherait d'en juger aucun. Chaque lot est donc un fichier, qui commence par sa consigne.

```tsv
lot	demandes	ce que la session peut faire	son juge
commentaires	commentaire	écrire ou réécrire des commentaires, et rien d'autre	les lexèmes des fichiers touchés sont les mêmes, commentaires ôtés (le juge actuel)
code	code	rendre le code plus clair, à comportement inchangé	les tests du projet passent ; pour Faust, le code produit sur le corpus est identique
à instruire	désaccord, pas compris	chercher, et dire ce qui est vrai ; ne rien corriger	aucun commit
à corriger	une conclusion « le code » que le lecteur a acceptée	réparer ce défaut, et rien d'autre ; un commit par défaut	un test échoue avant la correction et passe après ; les autres passent encore ; pour Faust, le code produit ne change que là où le défaut le touche
```

Le lot « à instruire » ne demande pas de réparation. La session conclut que la faute est dans le commentaire, dans le code, ou nulle part, et dit pourquoi. Le lecteur décide : fermer ; poser une remarque de genre commentaire, qui partira dans le lot correspondant ; ou, si la faute est dans le code, la faire corriger.

Le lot « à corriger » est le seul qui change le comportement. On n'y entre que par là : un défaut est d'abord instruit, puis corrigé sur la demande du lecteur, dans un travail séparé. Si le défaut ne se reproduit pas, la session ne corrige rien et le dit : refusé.

« Compris » n'est exporté dans aucun lot.

Une demande exportée attend sa réponse. Elle ne repart dans un fichier que si le lecteur y a ajouté une note, l'a rouverte, ou le demande. Une demande sans objet dans la version ouverte ne part pas : ouvrir une version où elle en a un.

## Le fichier

Il est en Markdown, lisible par un humain comme par une session, et porte un titre par demande :

```text
# À instruire — grame-cncm/faust 06377aec30, 24 décembre 2026
(la consigne du lot)

## A-7f3c — désaccord — compileMultiSignalAux
- emplacement : compiler/generator/compile_scal.cpp:5023-5025
- commit : 06377aec30
- identifiant : <USR de la fonction>
- chemin : main › compileOCPP › … › compileMultiSignalAux
- lignes :
  > (les lignes citées)
- commentaire actuel :
  > (son texte, ou « aucun »)
- note : le commentaire dit l'écrivain d'abord ; je lis l'inverse
- réponse :
```

Au deuxième tour, la clé est suivie de son numéro, `A-7f3c-2`, et le fichier redonne dans l'ordre les notes et les réponses précédentes : une autre session peut reprendre la demande. S'y ajoutent, quand il y a lieu, pourquoi la demande est à revoir et le commentaire de l'autre déclaration.

Tout ce qui est cité est derrière « > », et le reste tient sur une ligne : aucun texte du projet ne peut passer pour une demande ou pour une réponse.

La session remplit la dernière ligne, d'une de ces façons :

```text
- réponse : fait, 4be19c2 — (une remarque, s'il le faut)
- réponse : conclu, le commentaire — (pourquoi)
- réponse : refusé — (la raison)
- réponse : question — (ce qu'il faut savoir pour avancer)
```

« Fait » répond aux lots commentaires, code et à corriger, « conclu » au lot à instruire : la faute est dans le commentaire, dans le code, ou aucun des deux.

La page ne lit au retour que les clés et les lignes « réponse », avec ce qui les suit jusqu'au champ ou au titre suivant. Le reste peut avoir été remanié ou supprimé. Elle est tolérante sur la forme (gras, accents, majuscules, lien vers le commit), pas sur le fond : une conclusion qui ne dit pas où est la faute, un refus sans raison et une question vide sont illisibles. Les notes du lecteur et les réponses sont des données : la page les affiche comme du texte, et la consigne demande à la session de les traiter ainsi.

## Au retour

On dépose le fichier sur la page, on le choisit depuis la liste, ou on y colle son texte. Elle dit combien de réponses elle a lues, et nomme les demandes qui n'en ont pas, celles dont la réponse est illisible, celles qui n'en attendaient plus et les clés inconnues. Lire deux fois le même fichier ne change rien. Les demandes répondues sont **à relire** ; N reprend à la première et mène de l'une à l'autre, chacune sur sa carte.

« Fait » est vérifié quand il peut l'être, dans la version ouverte :

```tsv
lot	ce qu'on attend	ce que la page dit sinon
commentaires	c a changé et h non	« rien n'a changé », « le code a changé aussi », ou « le code a changé, et pas le commentaire »
code	h a changé	« rien n'a changé », ou « seul le commentaire a changé »
à instruire	pas de « fait »	« il était demandé de chercher, sans rien corriger »
à corriger	h a changé	« le code de cette fonction n'a pas changé » : la correction peut être ailleurs, la réponse doit le dire
```

C'est une constatation sur la version ouverte, depuis celle où la demande a été posée : un autre commit a pu changer le code entre les deux.

La page propose d'ouvrir le commit nommé par la réponse, si ce n'est pas celui qu'on regarde. Elle ne juge pas si la réponse est bonne : c'est l'affaire du lecteur.

# Le tirage au sort

On ne choisit pas au hasard quand on choisit soi-même : on va vers ce qu'on connaît, ce qui a l'air simple, ce qu'on soupçonne déjà. Un tirage au sort n'a pas ces penchants. Il suffit alors de peu de lectures pour dire quelque chose de tout le reste, à condition de dire aussi avec quelle précision.

## La population

::: definition [Population]
La **population** d'une page est l'ensemble des fonctions atteintes depuis ses points de départ, hors infrastructure, dans la version ouverte, avec ses réglages. En TypeScript et en JavaScript, un module qui lance quelque chose à son chargement en fait partie, avec ses seules lignes visibles.
:::

Pour Faust depuis `main`, ce sont 4 494 fonctions et 77 506 lignes de code. En partant de `compileOCPP`, 3 100 fonctions et 46 729 lignes. Une ligne de code porte autre chose que des blancs et du commentaire. Un tirage n'est possible que quand tout le projet est lu : avant, la population n'est pas connue.

On peut tirer dans une partie de la population :

- **le code changé** depuis la dernière visite : l'application sait le trouver, ce tirage reste à construire ;
- **le code que le corpus n'exécute jamais**, quand Ariane saura lire une mesure d'exécution.

Le bilan ne parle alors que de cette partie, et la nomme.

## Tirer

Le lecteur ouvre le tirage (T), choisit le nombre N de fonctions, puis tire. La page prend une **graine** s de 64 bits au générateur aléatoire du navigateur, et range la population :

```math
\text{rang}_s(f) = \text{SHA-256}\,(s \mathbin{\Vert} \text{commit} \mathbin{\Vert} \text{identifiant}(f))
```

Les N fonctions de plus petit rang sont tirées, dans cet ordre. Pour que ce calcul se refasse ailleurs, ce qui est condensé est un texte en UTF-8 : la graine en 16 chiffres hexadécimaux minuscules, puis la version telle que la page la montre (pour un dépôt, les dix premiers chiffres du commit), puis l'identifiant de la fonction, celui de clang, sans rien entre eux. Deux lignes suffisent en Python :

```text
rang = lambda f: hashlib.sha256((graine + commit + f).encode()).hexdigest()
tirage = sorted(population, key=rang)[:N]
```

::: proposition
Toutes les parties de N fonctions ont la même chance d'être tirées. Le même commit, la même population et la même graine donnent le même tirage, quel que soit l'ordre où les fonctions sont lues.
:::

::: proof
On suppose, comme il est d'usage, que SHA-256 se comporte comme une fonction tirée au hasard. Les rangs de deux fonctions distinctes sont alors indépendants et de même loi. Tous les ordres de la population sont donc aussi probables, et ses N premiers éléments forment une partie quelconque. Le rang ne dépend que de la graine, du commit et de l'identifiant ; il ne dépend pas de l'ordre de lecture.
:::

La graine vient après le commit
:   Elle est tirée au clic, et la page n'offre pas de la saisir pour un nouveau tirage. Quand le code est écrit, personne ne sait ce qui sera lu, pas même le lecteur.

Tous les tirages sont gardés
:   avec leur graine, leur date, leur population et leur bilan, même abandonnés. La page dit « troisième tirage sur ce commit ». Sans cela, on pourrait retirer jusqu'à obtenir une liste commode. Ce registre aide un lecteur de bonne foi ; il ne prouve rien à un tiers, puisqu'il est dans son navigateur.

Rejouer
:   Le bilan exporté finit par une ligne, que la page sait aussi copier. Elle donne le projet, le commit, ce qu'on tire, N, la graine, la taille de la population, son condensat, et l'adresse de la version avec ses réglages. Un autre lecteur la colle et lit les mêmes fonctions. Le tirage est alors dit « rejoué ». Si la population est différente, la page le signale ; si le projet ou la version ne sont pas ceux qui sont ouverts, elle ne tire pas et mène à la bonne version.

Voici celle d'un tirage dans Faust depuis `main` :

```text
ariane-tirage/1 projet=github%3Agrame-cncm%2Ffaust commit=06377aec30
  de=fonctions n=30 graine=7c1e09a4d2b85f36 population=4494
  condensat=782c8036ba449f6b
  page=%3Frepo%3Dgrame-cncm%2Ffaust%26ref%3D06377aec30
```

La page l'écrit d'un seul tenant ; coupée comme ici, elle se lit aussi. Le condensat de la population est fait des 16 premiers chiffres du SHA-256 de ses identifiants, rangés, un par ligne ; quand on tire des lignes, chacun est suivi d'une tabulation et de son nombre de lignes de code.

Un dossier du disque n'a pas de commit : l'empreinte de ses fichiers en tient lieu.

Un tirage est gardé comme une annotation : une suite d'événements, dont on calcule l'état, et deux copies se réunissent sans rien perdre.

```adt
Tirage     ::= Tirage(cle, projet, Evenement*)
Evenement  ::= Tirer(Quoi, n, graine, commit, departs, page, Population, Tiree*)
             | Passer(fonction)
             | Temps(fonction, duree)               (* mesuré : s'ajoute *)
             | Compter(fonction, duree)             (* dit par le lecteur : remplace *)
             | Clore
Quoi       ::= Fonctions | Lignes
Population ::= Population(fonctions, lignes, condensat)
Tiree      ::= Tiree(Ancre, lignes, fois)
```

Ce qu'on a trouvé n'y est pas : cela se lit dans les annotations. Les fonctions tirées y sont, avec les empreintes de leur texte, pour qu'un bilan se relise sans rouvrir la version.

## Lire un tirage

L'en-tête dit « Tirage : 7 sur 30 », et la bande de la carte « tirage 7 · à lire ». N ouvre la première fonction qui reste à lire, par le plus court chemin depuis le départ, comme la recherche : on la voit avec ce qui l'appelle. On lit, on ouvre ce qu'on veut, on annote avec les mêmes touches ; C puis 6 passe la fonction. Tant qu'elle n'a pas de verdict et n'est pas passée, N y ramène. Quand il n'en reste plus, N montre le bilan.

- Une fonction est **lue** quand elle a reçu un verdict pendant ce tirage. Un verdict plus ancien est montré, mais ne compte pas.
- Une fonction peut être **passée**. Elle n'est pas remplacée, et le bilan la compte.
- On lit dans l'ordre du tirage : le panneau ne nomme pas celles qui viennent. On peut revenir sur une fonction passée (Maj+N, ou le panneau) tant que le tirage n'est pas clos.
- On suspend un tirage et on le reprend. Il n'est suivi que dans la version où il a été tiré.
- On clôt un tirage quand on veut ; les fonctions qui restent sont comptées comme passées.
- N ne change pas en cours de route. Continuer « jusqu'à trouver quelque chose » fausserait le bilan ; pour en lire plus, on fait un autre tirage.

**Le temps passé** est mesuré, de l'ouverture de la fonction au verdict, quelles que soient les cartes ouvertes entre-temps. Il s'arrête quand la page est cachée, et après deux minutes sans un geste. Le lecteur peut le corriger ; le bilan dit alors « corrigé ».

## Le bilan

Pour chaque fonction tirée, le bilan se lit dans les annotations :

```tsv
critère	en défaut	inconnu
commentaire clair	une remarque commentaire	passée
code clair	une remarque code	passée
code conforme	une remarque désaccord	passée, ou pas compris sans désaccord
défaut confirmé	un désaccord ou un « pas compris » instruit, avec « le code » pour conclusion, que le lecteur a acceptée	passée, ou instruction pas encore finie
```

Toutes les annotations de la fonction ne comptent pas :

- le verdict compte s'il a été donné pendant le tirage ;
- une remarque compte si elle a été posée pendant le tirage, ou si elle était encore ouverte quand on a tiré ;
- l'un et l'autre doivent porter sur le texte tiré, et non sur celui d'une autre version ;
- une remarque retirée, ou fermée sans avoir eu de réponse, ne compte pas : le lecteur l'a reprise. Fermée après une réponse, elle compte : ce qu'elle disait était là ;
- le lecteur accepte une conclusion en fermant l'annotation, ou en faisant corriger le défaut. Si la correction est refusée et qu'il ferme, ce n'est pas un défaut.

Le dernier critère se remplit après coup, même après la clôture, quand le lot « à instruire » revient. Un soupçon n'est pas un défaut : les deux nombres sont donnés.

Soient M la taille de la population, n le nombre de fonctions tirées, x le nombre de celles qui sont en défaut et u celui des inconnues. Le bilan donne x sur n, et un intervalle pour la part K / M des fonctions de la population qui seraient en défaut si on les lisait toutes. X suit la loi hypergéométrique, puisqu'on tire sans remise :

```math
\begin{aligned}
  K_{\min} &= \min \{ K : P(X \geq x \mid K) > 2{,}5\,\% \} \\
  K_{\max} &= \max \{ K : P(X \leq x + u \mid K) > 2{,}5\,\% \}
\end{aligned}
```

C'est l'intervalle exact à 95 %. Les inconnues sont comptées comme bonnes pour la borne basse et comme mauvaises pour la borne haute : **passer une fonction élargit l'intervalle, et n'améliore jamais le bilan**.

Un exemple de présentation, dont les jugements sont inventés :

```text
Tirage du 24 décembre 2026, le premier sur ce commit
grame-cncm/faust 06377aec30, depuis main
30 fonctions sur 4 494, graine 7c1e09a4d2b85f36
27 lues, 3 passées ; 392 lignes de code

commentaire pas clair   9 sur 30, 3 inconnues   de 14 à 60 %
code non conforme       2 sur 30, 5 inconnues   de 0,8 à 43 %
défaut confirmé         1 sur 30, 5 inconnues   de 0,08 à 39 %
```

Les bornes sont arrondies vers l'extérieur, et le nombre de lectures est toujours écrit avant elles. Sur Faust, quand on n'a trouvé **aucun** défaut et rien passé, voici ce qu'on peut affirmer :

```tsv
fonctions lues, sans rien trouver	la part des fonctions en défaut est inférieure à
10	31 %
30	12 %
60	6 %
100	3,6 %
300	1,2 %
```

Deux précautions sont écrites sous chaque bilan :

- il parle de ce que **cette lecture** trouve : un défaut que le lecteur ne voit pas n'y est pas ;
- il parle des **fonctions**, qui sont très inégales. Voir ci-dessous.

Les bilans successifs s'affichent dans l'ordre, un par ligne. Deux tirages sur deux commits ne sont pas additionnés : ce ne sont pas les mêmes populations.

## Tirer des lignes

À probabilité égale, on tire surtout de petites fonctions. Dans Faust, 40 % ont cinq lignes de code ou moins, et les 10 % les plus longues contiennent 54 % des lignes. Un tirage de fonctions voit donc peu les longues, où un défaut se cache mieux.

En option, on tire N **lignes** de code, et on lit la fonction de chacune. Une fonction a alors autant de chances que de lignes. Le tirage se fait avec remise : la j-ième, de 1 à N, a pour numéro les 64 premiers bits du SHA-256 de la graine, du commit et de j, modulo le nombre de lignes. Les fonctions sont rangées par identifiant, et leurs lignes numérotées à partir de 0. Une fonction tirée deux fois est lue une fois et comptée deux fois.

```tsv
	30 fonctions tirées	30 lignes tirées
à lire, en médiane	455 lignes	3 570 lignes
neuf fois sur dix, entre	270 et 1 000	2 000 et 5 400
le bilan parle	des fonctions	des lignes : la part du code qui est dans une fonction en défaut
```

L'intervalle est celui de la loi binomiale, avec la même règle pour les inconnues. Les bilans des deux sortes sont séparés, et ne se comparent pas. Le tirage de fonctions reste celui qu'on propose d'abord.

# Ce qui est gardé

Tout reste dans le navigateur, et rien n'est envoyé. Contrairement au modèle, les annotations ne se recalculent pas : les perdre serait perdre des heures de lecture.

- Elles sont dans IndexedDB, dans une base à part, par projet, et non par version. Les marques actuelles deviennent des remarques de genre commentaire, sans empreinte, donc à revoir.
- Deux onglets du même projet peuvent annoter en même temps : chaque annotation est rangée à part, et les onglets se préviennent.
- **Une sauvegarde** écrit toutes les annotations et tous les tirages dans un fichier JSON, avec leurs événements. La relire dans un autre navigateur réunit les deux ensembles d'événements ; la relire deux fois ne change rien.
- La liste dit combien d'annotations ont été posées ou modifiées depuis la dernière sauvegarde. Si le navigateur ne garde rien (une fenêtre privée), elle le dit.
- Une page autonome n'a pas de nom de projet : ses annotations sont gardées sous le nom écrit dans son en-tête.
- Effacer un projet de Récents demande confirmation s'il a des annotations ou des tirages, et propose la sauvegarde.

Les annotations et les tirages appartiennent au lecteur : ils ne sont pas dans l'adresse, et un lien partagé ne les montre pas.

# Les juges

```tsv
règle	juge
les empreintes	sur des changements plantés (espaces, retour à la ligne, commentaire de tête, commentaire du corps, chaîne, lexème, nom de la fonction), h et c changent quand ils le doivent, et seulement alors ; la page et un programme Python écrit à part donnent les mêmes sur Faust, ninja et tinyxml2
les lexèmes	pour chaque texte de Faust, ses commentaires ôtés par gcc, h ne change pas
à revoir	pour chaque genre et chaque changement planté, l'état attendu ; une fonction renommée, déplacée, retirée
les lignes citées	des lignes déplacées, répétées, modifiées : la place attendue, ou la tête de la carte
le geste	C et un chiffre, en deux frappes : la carte, la ligne lue, le défilement et le temps sont les mêmes avant et après ; de même avec les touches d'un clavier français
la vie d'une annotation	toutes les suites de cinq événements au plus : aucune réponse ne ferme, aucune annotation ne disparaît
l'aller-retour	des annotations au hasard, exportées, répondues, relues : les mêmes réponses aux mêmes clés ; un fichier abîmé : chaque réponse illisible est nommée, les autres sont prises
la réunion	réunir deux sauvegardes dans un ordre ou dans l'autre, une ou deux fois, donne la même chose ; aucun événement perdu ; de même avec deux onglets
le texte hostile	une note, une réponse et une sauvegarde qui contiennent du HTML et du JavaScript : affichées telles quelles ; un commentaire qui contient une fausse réponse : aucune réponse lue
la population	exactement les fonctions que codemodel.py dit atteintes et hors infrastructure
les lignes de code	la page et un programme Python écrit à part en comptent autant, pour chaque fonction de Faust
ce qui compte	des annotations posées, répondues, fermées avant, pendant et après le tirage, sur le même texte ou sur un autre : pour chaque critère, le bilan attendu
la lecture	sur Faust, ninja et tinyxml2, trente fonctions puis trente lignes, tirées et lues jusqu'au bout : N mène à chacune, dans l'ordre, par le chemin de la recherche ; le bilan compte ce qui a été dit
le tirage	la page et un programme Python donnent la même liste pour la même graine ; sur 10 000 graines et une petite population, chaque fonction et chaque paire sortent aussi souvent que prévu (test du χ²)
le bilan	les bornes sont celles d'un calcul en nombres exacts ; pour chaque vraie valeur, les tirages dont l'intervalle la contient ont ensemble une probabilité d'au moins 95 %, calculée exactement ; passer une fonction ne le resserre jamais
le réseau	aucune requête pendant qu'on annote, qu'on tire et qu'on exporte
```

# Le plan

Trois livraisons, chacune utile seule. Elles prennent place après l'étape 1 de l'application.

Annoter
:   **Construit** (23 décembre 2026). Les empreintes, les cinq genres, les lignes, l'état « à revoir », la liste, la sauvegarde ; et l'export du seul lot « commentaires », que les marques avaient déjà. C'est fini quand on lit un quart d'heure en annotant sans quitter le clavier, et qu'on retrouve tout sur la version du lendemain, avec ce qui est à revoir.

L'aller-retour
:   **Construit** (23 décembre 2026). Les lots et leurs consignes, le retour du fichier, la relecture. C'est fini quand un lot de chaque sorte a fait l'aller-retour avec une vraie session sur Faust.
:   Un essai l'a fait sur une copie de Faust, avec des demandes d'essai et une session neuve qui n'avait que les consignes : six demandes, six réponses lues, deux commits. Sur la version obtenue, la page constate que les trois commentaires ont changé sans le code, et que le code clarifié a changé. Les consignes ont été précisées d'après les remarques de cette session : la portée du lot « code », les tests qui n'ont pas pu tourner, la langue des commentaires. Il reste à le refaire avec les demandes d'un vrai lecteur, et avec le lot « à corriger », ajouté après cet essai.

Tirer au sort
:   **Construit** (23 décembre 2026). Le tirage de fonctions, la lecture suivie, le bilan ; puis le tirage de lignes. C'est fini quand un premier tirage de 30 fonctions de Faust a été lu jusqu'au bout. Les juges l'ont fait, avec des verdicts pris au hasard : la mécanique va jusqu'au bout, mais ce n'est pas une lecture. Il reste à le faire avec un vrai lecteur. Les deux parties de population (code changé, code jamais exécuté) s'ajoutent quand ce dont elles dépendent existe.

# Hors périmètre

- **Corriger depuis Ariane.** Elle lit ; un éditeur ou une session écrit.
- **Annoter à plusieurs.** Une sauvegarde peut être réunie à celle d'un autre, mais la page ne dit pas encore qui a annoté.
- **Suivre l'effet d'un changement chez les appelants.** « Compris » ne dit rien des fonctions appelées.
- **Noter les gens.** Un bilan parle d'un code à un commit, et non de son auteur.

# Les décisions à prendre

```tsv
question	proposition	pourquoi
Quand le faire ?	avant TypeScript	cela sert tout de suite à relire Faust ; TypeScript n'en dépend pas
Comment reviennent les réponses ?	un fichier déposé sur la page	écrites dans le dépôt de Faust, elles se mêleraient au code ; mais il faut porter le fichier à la main
Quel juge pour un code clarifié ?	les tests du projet, et pour Faust le code produit identique sur le corpus	c'est le plus sûr signe d'un comportement inchangé ; il interdit une clarification qui changerait l'ordre des calculs
Combien de fonctions par défaut ?	30	environ 455 lignes à lire ; en dessous, le bilan ne dit presque rien
Un soupçon compte-t-il comme un défaut ?	non, les deux nombres sont donnés	le bilan serait sinon celui des doutes du lecteur
Faut-il un tirage de lignes ?	oui, en option, après celui des fonctions	la moitié du code est dans une fonction sur dix
```

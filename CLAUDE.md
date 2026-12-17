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
  chargée d'ailleurs (pas de CDN). `extract/timetree.py --html` en fait une page autonome.
- **L'extraction** est en Python 3, avec la seule bibliothèque standard à l'étape 1 ; libclang
  viendra à l'étape 2.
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
```

`navigation.js` vérifie que chaque flèche est défaite par la flèche opposée et que l'historique
du navigateur défait un saut. Une propriété de la spécification qui n'a pas de juge en reçoit un.

## Git

Comme dans faust-migration : pas de branche de session ; on travaille sur `main` local, recalé sur
`origin/main` avant de commencer et avant chaque commit, et on pousse une suite linéaire.

```bash
git fetch origin main && git rebase origin/main
git push origin HEAD:main
```

Jamais de `--force` sur main. Un travail convenu avec Yann part sur main aussitôt.

## Les spécifications

Au format markpage, avec les conventions de faust-migration (en-tête YAML, bloc `::: toc+`, pas
de titre `#` dans le corps, partie formelle selon `AI-AUTHORING.md` de markpage). Vérifier avec
`npx -y @orlarey/markpage check specification/<note>.md`.

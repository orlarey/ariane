# D'où viennent les fichiers fournis

Deux fichiers de ce dossier ne sont pas écrits ici. `reader/vendor.mjs` les refait, à partir du paquet que
npm distribue (`npm pack typescript@6.0.3`), dont il vérifie l'empreinte publiée.

| Fichier | Contenu | Licence |
| :--- | :--- | :--- |
| `typescript.js` | le compilateur TypeScript 6.0.3, tel que le paquet le donne ; seule sa dernière ligne change : elle nommait une carte de source, elle exporte le compilateur | Apache 2.0 |
| `typescript-libs.json.gz` | les 93 descriptions du langage et du navigateur (`lib.*.d.ts`) que `lib.esnext.full.d.ts` nomme, inchangées | Apache 2.0 |

`licences/TypeScript.txt` donne le texte de la licence, et `licences/TypeScript-notices.txt` les notices des éléments que
TypeScript reprend.

La page ne charge ces fichiers que pour un projet en TypeScript ou en JavaScript. Le compilateur n'y sert qu'à lire : il
donne l'arbre des textes et le sens des noms, et n'écrit rien.

`node reader/vendor.mjs --check` dit si `typescript.js` est bien celui du paquet, sa dernière ligne mise à part.

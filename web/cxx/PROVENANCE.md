# D'où viennent les fichiers fournis

Deux fichiers de ce dossier ne sont pas écrits ici. `reader/build.sh` les refait.

| Fichier | Contenu | Licence |
| :--- | :--- | :--- |
| `reader.wasm.gz`, `reader.js` | clang et LLVM 18.1.8, compilés avec `reader/reader.cpp` | Apache 2.0 avec l'exception de LLVM |
| | la bibliothèque d'exécution d'Emscripten 7.0.5 | MIT |
| | `reader/reader.cpp`, écrit pour Ariane | AGPL 3 ou suivante, comme le reste d'Ariane |
| `headers.json.gz` | 571 en-têtes de libstdc++ 13.3.0 | GPL 3 avec l'exception de la bibliothèque d'exécution de GCC |
| | 477 en-têtes de la glibc 2.39 | LGPL 2.1 ou suivante |
| | 66 en-têtes du noyau Linux 6.8 | GPL 2 avec la note sur les appels système |
| | 157 en-têtes de clang 18 | Apache 2.0 avec l'exception de LLVM |

Les en-têtes viennent des paquets d'Ubuntu 24.04 (`libstdc++-13-dev`, `libc6-dev`,
`linux-libc-dev`, `libclang-common-18-dev`). Leur texte est inchangé : chacun garde sa notice. Ils
ne servent qu'à lire le code d'un projet.

Le dossier `licences/` donne le texte de ces licences : celles de clang et LLVM (`LLVM.txt`) et d'Emscripten
(`Emscripten.txt`), la notice de chaque paquet d'Ubuntu (l'exception de GCC est dans celle de `libstdc++-13-dev`), et la
GPL 2, la GPL 3 et la LGPL 2.1 en entier. Chaque en-tête du noyau nomme lui-même la note qui le concerne
(`GPL-2.0 WITH Linux-syscall-note`).

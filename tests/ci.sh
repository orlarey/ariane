#!/bin/bash
# What the judges need on a bare Ubuntu 24.04, and the judge of the table on a real project (.github/workflows/publier.yml).
#
#   ci.sh clang            libclang 18, its Python bindings and the headers
#   ci.sh browser          Playwright and its Chromium
#   ci.sh table PROJECT    tests/pile.js on ninja, tinyxml2 or markpage: every scene, two at a time, then the walks
#   ci.sh typescript       the judges of the TypeScript reader on faustcode and on Ariane itself
set -euo pipefail
cd "$(dirname "$0")/.."

# A project at a commit that is known, in a new folder.
take() { git init -q "$3"; git -C "$3" fetch -q --depth 1 "$1" "$2"; git -C "$3" -c advice.detachedHead=false checkout -q --detach FETCH_HEAD; }
MARKPAGE=e26034aa7350c1f825734dad161b3c743be0bb54 FAUSTCODE=0a74c0cab0f7e86e6deaddb3b3458f342b0a33a3

case "$1" in
  clang)
    sudo apt-get update -q
    sudo apt-get install -qy libclang1-18 libclang-common-18-dev libstdc++-13-dev
    pip install --break-system-packages -q clang==18.1.8 ;;
  browser)
    npm install --no-save --no-package-lock --silent playwright@1.63.0
    npx playwright install --with-deps chromium ;;
  typescript)
    work=$(mktemp -d)
    take https://github.com/orlarey/faustcode "$FAUSTCODE" "$work/faustcode"
    node tests/ts.mjs
    node tests/liens-ts.mjs "$work/faustcode"
    node tests/liens-ts.mjs .
    node tests/page-ts.mjs "$work/faustcode" "$work/model.json" "$work/page.html"
    node tests/prints-ts.mjs "$work/faustcode" "$work/model.json" "$work/page.html"
    node tests/couverture.mjs "$work/faustcode" webapp/index.html --steps 200
    node tests/page-ts.mjs tests/projet-ts "$work/small.json"
    node tests/couverture.mjs . web/index.html --steps 300 --give "#file=$work/small.json" ;;
  table)
    work=$(mktemp -d)
    case "$2" in
      ninja) from=https://github.com/ninja-build/ninja tag=v1.12.1 ;;
      tinyxml2) from=https://github.com/leethomason/tinyxml2 tag=10.0.0 ;;
      markpage) from=https://github.com/orlarey/markpage tag=$MARKPAGE ;;
      *) echo "ninja, tinyxml2 or markpage" >&2; exit 2 ;;
    esac
    if [ "$2" = markpage ]; then
      take "$from" "$tag" "$work/project"
      node tests/liens-ts.mjs "$work/project"
      node tests/page-ts.mjs "$work/project" "$work/model.json" "$work/page.html"
      node tests/prints-ts.mjs "$work/project" "$work/model.json" "$work/page.html"
    else
      git -c advice.detachedHead=false clone -q --depth 1 --branch "$tag" "$from" "$work/project"
      # The example of tinyxml2, and not what is given with it, which has a main too.
      rm -rf "$work/project/contrib"
      : > "$work/none.txt"
      node reader/read.mjs "$work/project" --out "$work/index.json"
      python3 extract/codemodel.py --index "$work/index.json" --root "$work/project" --infrastructure "$work/none.txt" --describe "$2 $tag" --out "$work/model.json" --html "$work/page.html"
      python3 tests/prints.py "$work/model.json"
      python3 tests/draw.py "$work/model.json"
      python3 tests/since.py "$work/model.json"
    fi
    printf '%s\n' search beside notes draw table names keys | WALK=0 TICKS=0 xargs -P 2 -I{} sh -c "SCENES={} node tests/pile.js '$work/page.html' > '$work/{}.txt' 2>&1; code=\$?; echo '== {}'; tail -20 '$work/{}.txt'; exit \$code"
    SCENES=0 WALK=300 TICKS=600 node tests/pile.js "$work/page.html" ;;
  *) echo "clang, browser, typescript or table" >&2; exit 2 ;;
esac

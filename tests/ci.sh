#!/bin/bash
# What the judges need on a bare Ubuntu 24.04, and the judge of the table on a real project (.github/workflows/publier.yml).
#
#   ci.sh clang            libclang 18, its Python bindings and the headers
#   ci.sh browser          Playwright and its Chromium
#   ci.sh table PROJECT    tests/pile.js on ninja or tinyxml2: every scene, two at a time, then the walks
set -euo pipefail
cd "$(dirname "$0")/.."

case "$1" in
  clang)
    sudo apt-get update -q
    sudo apt-get install -qy libclang1-18 libclang-common-18-dev libstdc++-13-dev
    pip install --break-system-packages -q clang==18.1.8 ;;
  browser)
    npm install --no-save --no-package-lock --silent playwright@1.63.0
    npx playwright install --with-deps chromium ;;
  table)
    case "$2" in
      ninja) from=https://github.com/ninja-build/ninja tag=v1.12.1 ;;
      tinyxml2) from=https://github.com/leethomason/tinyxml2 tag=10.0.0 ;;
      *) echo "ninja or tinyxml2" >&2; exit 2 ;;
    esac
    work=$(mktemp -d)
    git -c advice.detachedHead=false clone -q --depth 1 --branch "$tag" "$from" "$work/project"
    # The example of tinyxml2, and not what is given with it, which has a main too.
    rm -rf "$work/project/contrib"
    : > "$work/none.txt"
    node reader/read.mjs "$work/project" --out "$work/index.json"
    python3 extract/codemodel.py --index "$work/index.json" --root "$work/project" --infrastructure "$work/none.txt" --describe "$2 $tag" --out "$work/model.json" --html "$work/page.html"
    python3 tests/prints.py "$work/model.json"
    python3 tests/draw.py "$work/model.json"
    printf '%s\n' search beside notes draw others | WALK=0 TICKS=0 xargs -P 2 -I{} sh -c "SCENES={} node tests/pile.js '$work/page.html' > '$work/{}.txt' 2>&1; code=\$?; echo '== {}'; tail -20 '$work/{}.txt'; exit \$code"
    SCENES=0 WALK=300 TICKS=600 node tests/pile.js "$work/page.html" ;;
  *) echo "clang, browser or table" >&2; exit 2 ;;
esac

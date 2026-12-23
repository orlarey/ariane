#!/bin/bash
# Build the C++ reader of the page: clang 18 and reader.cpp, compiled to WebAssembly.
#
#   reader/build.sh WORK        writes web/cxx/reader.js, reader.wasm.gz, headers.json.gz and version.json
#   reader/build.sh WORK link   the last step alone, when only reader.cpp has changed
#
# WORK is a folder for what is downloaded and built (about 3 GB). The first build compiles clang, about
# 1 800 files: the better part of an hour on four cores. It asks for
# cmake, ninja, python3, and llvm-tblgen and clang-tblgen of llvm 18 (packages llvm-18 and
# clang-18), and, for the headers, for an Ubuntu 24.04 with libstdc++-13-dev.
#
# The version of clang is the one of extract/codeindex.py: the two readers can be compared exactly.
set -euo pipefail

LLVM=18.1.8
LLVM_SHA256=0b58557a6d32ceee97c8d533a59b9212d87e0fc4d2833924eb6c611247db2f2a
EMSDK=7.0.5
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=$HERE/../web/cxx
mkdir -p "$1"
WORK=$(cd "$1" && pwd)
cd "$WORK"

if [ ! -d emsdk ]; then
  curl -sSfL -o emsdk.tar.gz https://github.com/emscripten-core/emsdk/archive/refs/tags/$EMSDK.tar.gz
  mkdir emsdk && tar xzf emsdk.tar.gz -C emsdk --strip-components=1
  (cd emsdk && ./emsdk install $EMSDK && ./emsdk activate $EMSDK)
fi
# shellcheck disable=SC1091
. emsdk/emsdk_env.sh >/dev/null 2>&1

if [ "${2:-}" != link ]; then
  if [ ! -d llvm ]; then
    curl -sSfL -o llvm.tar.xz https://github.com/llvm/llvm-project/releases/download/llvmorg-$LLVM/llvm-project-$LLVM.src.tar.xz
    echo "$LLVM_SHA256  llvm.tar.xz" | sha256sum -c -
    mkdir llvm && tar xJf llvm.tar.xz -C llvm --strip-components=1 --wildcards '*/llvm/*' '*/clang/*' '*/cmake/*' '*/third-party/*'
  fi
  # No target: clang reads the code, it does not compile it. No thread: a page cannot share memory
  # between workers without HTTP headers that a static host does not let one choose.
  [ -f bw/build.ninja ] || emcmake cmake -G Ninja -S llvm/llvm -B bw \
    -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS_RELEASE="-O2 -DNDEBUG" -DCMAKE_C_FLAGS_RELEASE="-O2 -DNDEBUG" \
    -DLLVM_ENABLE_PROJECTS=clang -DLLVM_TARGETS_TO_BUILD="" -DLLVM_DEFAULT_TARGET_TRIPLE=x86_64-unknown-linux-gnu \
    -DLLVM_TABLEGEN="$(command -v llvm-tblgen-18)" -DCLANG_TABLEGEN="$(command -v clang-tblgen-18)" \
    -DLLVM_ENABLE_THREADS=OFF -DLLVM_ENABLE_PIC=OFF -DLIBCLANG_BUILD_STATIC=ON \
    -DLLVM_ENABLE_ZLIB=OFF -DLLVM_ENABLE_ZSTD=OFF -DLLVM_ENABLE_LIBXML2=OFF -DLLVM_ENABLE_TERMINFO=OFF \
    -DLLVM_ENABLE_LIBEDIT=OFF -DLLVM_ENABLE_BACKTRACES=OFF -DLLVM_ENABLE_CRASH_OVERRIDES=OFF \
    -DLLVM_BUILD_TOOLS=OFF -DLLVM_BUILD_UTILS=OFF -DLLVM_INCLUDE_TESTS=OFF -DLLVM_INCLUDE_BENCHMARKS=OFF \
    -DLLVM_INCLUDE_EXAMPLES=OFF -DLLVM_INCLUDE_DOCS=OFF -DCLANG_INCLUDE_TESTS=OFF -DCLANG_INCLUDE_DOCS=OFF \
    -DCLANG_ENABLE_ARCMT=OFF -DCLANG_ENABLE_STATIC_ANALYZER=OFF -DCLANG_ENABLE_OBJC_REWRITER=OFF -DCLANG_BUILD_TOOLS=OFF
  ninja -C bw libclang
  python3 "$HERE/headers.py" --out "$OUT/headers.json.gz"
fi

mkdir -p out
em++ -std=c++20 -O2 -fno-exceptions -fno-rtti -DCINDEX_NO_EXPORTS -Illvm/clang/include "$HERE/reader.cpp" bw/lib/*.a -o out/reader.js \
  --no-entry -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=web,worker,node -sDYNAMIC_EXECUTION=0 -sFORCE_FILESYSTEM -lnodefs.js \
  -sALLOW_MEMORY_GROWTH -sINITIAL_MEMORY=128MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=32MB \
  -sEXPORTED_FUNCTIONS=_ariane_read,_ariane_precompile,_ariane_forget,_malloc,_free \
  -sEXPORTED_RUNTIME_METHODS=FS,NODEFS,HEAPU8,UTF8ToString,stringToUTF8,lengthBytesUTF8
cp out/reader.js "$OUT/reader.js"
gzip -9nc out/reader.wasm > "$OUT/reader.wasm.gz"
# What the answers kept by the page depend on: the reader, and the headers it gives to clang.
printf '{ "version": "%s" }\n' "$(cat "$OUT/reader.wasm.gz" "$OUT/headers.json.gz" "$OUT/unit.js" | sha1sum | cut -c1-12)" > "$OUT/version.json"
ls -l out/reader.wasm "$OUT"/reader.wasm.gz "$OUT"/headers.json.gz

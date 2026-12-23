#!/usr/bin/env python3
"""The headers of the system that the page gives to its C++ reader.

A page has no /usr/include. This program gathers, from the Linux it runs on, the
headers of the C++ library (libstdc++ 13), those of the C library (glibc), those
of the kernel that they include, and those of clang itself (its builtins, with the
intrinsics of x86 only), and writes them in one compressed file.

  headers.py --out web/cxx/headers.json.gz

The file is {path: text}, the paths as web/cxx/unit.js mounts them: sys/ for
/usr/include, clang/include/ for those of clang.
"""

import argparse
import gzip
import json
import os
import re
import subprocess
import sys

CLANG = os.environ.get("ARIANE_CLANG_RESOURCE", "/usr/lib/llvm-18/lib/clang/18/include")
USR = "/usr/include/"
MULTI = USR + "x86_64-linux-gnu/"
# Of clang's own headers, those of other processors and languages are left out.
OTHER = re.compile(r"arm|neon|sve|sme|altivec|riscv|hexagon|hvx|s390|vecintrin|opencl|cuda|hlsl|wasm|loongarch|lasx|lsx"
                   r"|ppc|msa|velintrin|amdgpu|gpu|openmp|htm|bfloat|mips|cdefs|sifive|hexagon|ptrauth|xray|orc|fuzzer|sanitizer|profile", re.I)


def of_package(name):
    """The files of a Debian package under /usr/include."""
    out = subprocess.run(["dpkg", "-L", name], capture_output=True, text=True, check=True).stdout.split("\n")
    return {p for p in out if p.startswith(USR) and os.path.isfile(p)}


def included(files):
    """The headers that these include, all the way down, among those of the system."""
    dirs = [USR + "c++/13/", MULTI + "c++/13/", USR + "c++/13/backward/", MULTI, USR]
    todo, seen = list(files), set(files)
    while todo:
        p = todo.pop()
        with open(p, encoding="utf-8", errors="replace") as fh:
            for x in re.findall(r"^[ \t]*#[ \t]*include(?:_next)?[ \t]*[<\"]([^>\"]+)[>\"]", fh.read(), re.M):
                for d in [os.path.dirname(p) + "/"] + dirs:
                    q = os.path.normpath(d + x)
                    if q.startswith(USR) and os.path.isfile(q) and q not in seen:
                        seen.add(q)
                        todo.append(q)
    return seen


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    ours = {p for p in of_package("libstdc++-13-dev") if "/c++/13/" in p}
    ours |= of_package("libc6-dev")
    files = {"sys/" + p[len(USR):]: p for p in included(ours) if "/c++/13/ext/pb_ds/" not in p}
    for d, dirs, names in os.walk(CLANG):
        for n in names:
            p = os.path.join(d, n)
            r = os.path.relpath(p, CLANG)
            if n.endswith((".h", ".inc")) and not OTHER.search(r):
                files["clang/include/" + r] = p
    texts = {}
    for k in sorted(files):
        with open(files[k], encoding="utf-8", errors="replace") as fh:
            texts[k] = fh.read()
    data = json.dumps(texts, ensure_ascii=False, separators=(",", ":")).encode()
    with open(args.out, "wb") as fh:
        fh.write(gzip.compress(data, 9, mtime=0))
    print(f"{args.out}: {len(texts)} headers, {len(data) / 1e6:.1f} MB, {os.path.getsize(args.out) / 1e6:.2f} MB compressed",
          file=sys.stderr)


if __name__ == "__main__":
    main()

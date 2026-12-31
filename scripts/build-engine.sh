#!/bin/sh
# Compile the Blood engine to site/unlife.wasm. Needs Blood 0.0.29, clang 16+ and wasm-ld.
set -eu
cd "$(dirname "$0")/.."
blood="${BLOOD:-blood}"
want="$(cat .blood-version)"
"$blood" --version | grep -qF "blood $want " || { echo "Blood $want is required" >&2; exit 1; }
out="$PWD/site/unlife.wasm"
cd engine
"$blood" build . --target wasm32-unknown-unknown --emit cdylib --release -o "$out"

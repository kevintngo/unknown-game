#!/bin/sh
# Runs every part of the clearance check at the same time and prints one report each.
# usage: tools/check.sh path/to/check.mjs [extra options]
check="$1"; shift
cd "$(dirname "$0")/.." || exit 1
out=$(mktemp -d)
for part in whelks puffers eel scallops jumbo crowd sold; do
  PART=$part node "$check" tools/check-scene.js "$@" > "$out/$part.txt" 2>&1 &
done
wait
for part in whelks puffers eel scallops jumbo crowd sold; do echo "=== $part"; cat "$out/$part.txt"; done
rm -r "$out"

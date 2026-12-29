#!/bin/sh
# Runs the parts of the clearance check side by side, a few at a time, and prints one report each.
# usage: [PARTS="boss rage"] tools/check.sh path/to/check.mjs [extra options]
check="$1"; shift
cd "$(dirname "$0")/.." || exit 1
parts=${PARTS:-"stacks puffers shield jumbo doorway crumbs belts hall peekers cold boss rage beaten sold"}
out=$(mktemp -d)
echo "$parts" | tr ' ' '\n' | OUT="$out" CHECK="$check" xargs -P "${JOBS:-7}" -I{} sh -c 'PART={} node "$CHECK" tools/check-scene.js "$@" > "$OUT/{}.txt" 2>&1' sh "$@"
for part in $parts; do echo "=== $part"; cat "$out/$part.txt"; done
rm -r "$out"

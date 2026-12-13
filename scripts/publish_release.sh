#!/usr/bin/env bash
# Publish a draft release made by build.yml: set its notes, copy them into
# latest.json (so the in-app updater shows what's new), then publish.
# The repo uses immutable releases, so latest.json must be fixed while it is
# still a draft. Usage: scripts/publish_release.sh v2.3.0 notes.md
set -euo pipefail
TAG=$1 NOTES=$2
REPO=JingZhaoQi/EchoSmith
DIR=$(mktemp -d)
trap 'rm -rf "$DIR"' EXIT

[[ $(gh release view "$TAG" -R "$REPO" --json isDraft --jq .isDraft) == true ]] \
  || { echo "$TAG is not a draft; immutable releases cannot be changed" >&2; exit 1; }
gh release download "$TAG" -R "$REPO" -p latest.json -D "$DIR"
jq --rawfile notes "$NOTES" '.notes = $notes' "$DIR/latest.json" > "$DIR/out.json"
mv "$DIR/out.json" "$DIR/latest.json"
gh release upload "$TAG" -R "$REPO" "$DIR/latest.json" --clobber
gh release edit "$TAG" -R "$REPO" --notes-file "$NOTES" --title "EchoSmith ${TAG#v}" --draft=false --latest

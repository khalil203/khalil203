#!/usr/bin/env bash
# Publish helper: bump the version everywhere so every device force-updates.
set -e; cd "$(dirname "$0")"
V=$(( $(grep -o '"v":"[0-9]*"' version.json | grep -o '[0-9]*') + 1 ))
echo "{\"v\":\"$V\"}" > version.json
sed -i -E "s/\?v=[0-9]+\"/?v=$V\"/g; s/window.APP_V = '[0-9]+'/window.APP_V = '$V'/" index.html
sed -i -E "s/jarvis-v[0-9]+'/jarvis-v$V'/" sw.js
echo "version $V"

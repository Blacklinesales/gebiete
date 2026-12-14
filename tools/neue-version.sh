#!/bin/sh
# Setzt eine neue Versionsnummer für die Team-App (index.html + version.json).
# Die App zeigt dann allen offenen Geräten „Neue Version – tippen zum Aktualisieren“.
set -e
cd "$(dirname "$0")/.."
V=$(date +%Y-%m-%d-%H%M)
sed -i -E "s/APP_V='[^']*'/APP_V='$V'/; s/app\.(js|css)\?v=[^\"]*/app.\1?v=$V/g" team/index.html
printf '{"v":"%s"}\n' "$V" > team/version.json
echo "Neue Version: $V"

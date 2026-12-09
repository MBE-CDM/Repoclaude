#!/bin/sh
# Lance la console de test des flux (macOS / Linux) – prérequis : Java 17+.
# Ouvre ensuite http://localhost:8090/console/  (Ctrl+C pour arrêter)
set -eu
cd "$(dirname "$0")/.."
JAR="target/middleware-eqdom-0.1.0.jar"
PORT="${CONSOLE_PORT:-8090}"
# Une ancienne console encore lancée garderait le port : le navigateur afficherait l'ancienne version.
if command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Le port $PORT est déjà utilisé : une ancienne console tourne encore."
  echo "Arrêtez-la (Ctrl+C dans sa fenêtre) ou exécutez :  kill \$(lsof -t -iTCP:$PORT -sTCP:LISTEN)"
  exit 1
fi
# Recompile si le jar est absent ou plus ancien que le code (après un git pull)
if [ ! -f "$JAR" ] || [ -n "$(find src pom.xml -newer "$JAR" 2>/dev/null | head -n 1)" ]; then
  echo "Compilation de la dernière version..."
  ./mvnw -q -B package -DskipTests
fi
echo "Version : $(git log -1 --format='%h %s' 2>/dev/null || echo inconnue)"
echo "Console : http://localhost:${CONSOLE_PORT:-8090}/console/"
# Accès depuis un iPhone / un autre appareil du même Wi-Fi : CONSOLE_ADRESSE=0.0.0.0 ./scripts/console.sh
if [ "${CONSOLE_ADRESSE:-127.0.0.1}" != "127.0.0.1" ]; then
  IP="$( (ipconfig getifaddr en0 || ipconfig getifaddr en1 || hostname -I | cut -d' ' -f1) 2>/dev/null | head -n 1)"
  echo "Depuis l'iPhone (même Wi-Fi) : http://${IP:-<adresse IP du Mac>}:${CONSOLE_PORT:-8090}/console/"
  echo "ATTENTION : console sans mot de passe, visible par tout le réseau Wi-Fi. Ctrl+C pour l'arrêter."
fi
exec java -jar "$JAR" --spring.profiles.active=console

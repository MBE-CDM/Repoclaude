#!/bin/sh
# Lance la console de test des flux (macOS / Linux) – prérequis : Java 17+.
# Ouvre ensuite http://localhost:8090/console/  (Ctrl+C pour arrêter)
set -eu
cd "$(dirname "$0")/.."
JAR="target/middleware-eqdom-0.1.0.jar"
# Recompile si le jar est absent ou plus ancien que le code (après un git pull)
if [ ! -f "$JAR" ] || [ -n "$(find src pom.xml -newer "$JAR" 2>/dev/null | head -n 1)" ]; then
  echo "Compilation de la dernière version..."
  ./mvnw -q -B package -DskipTests
fi
echo "Console : http://localhost:${CONSOLE_PORT:-8090}/console/"
exec java -jar "$JAR" --spring.profiles.active=console

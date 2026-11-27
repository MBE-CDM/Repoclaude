#!/bin/sh
# Lance la console de test des flux (macOS / Linux) – prérequis : Java 17+.
# Ouvre ensuite http://localhost:8090/console/  (Ctrl+C pour arrêter)
set -eu
cd "$(dirname "$0")/.."
JAR="target/middleware-eqdom-0.1.0.jar"
[ -f "$JAR" ] || ./mvnw -q -B package -DskipTests
echo "Console : http://localhost:${CONSOLE_PORT:-8090}/console/"
exec java -jar "$JAR" --spring.profiles.active=console

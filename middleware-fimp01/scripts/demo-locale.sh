#!/bin/sh
# Démonstration locale du middleware FIMP-01 (macOS ou Linux) – prérequis : Java 17+, Maven, Docker Desktop démarré.
# Lance un Infocentre fictif (PostgreSQL dans Docker) chargé avec l'exemple de la fiche, puis exécute le job
# en pattern BATCH_CSV : le « transfert CFT » est simulé par une copie dans target/demo/hub.
set -eu
cd "$(dirname "$0")/.."
DEMO="$PWD/target/demo"
PORT="${DEMO_PG_PORT:-55432}"
JAR="target/middleware-fimp01-0.1.0.jar"

echo "==> 1/4 Infocentre fictif (PostgreSQL, port $PORT)"
docker rm -f fimp01-demo-pg >/dev/null 2>&1 || true
docker run -d --name fimp01-demo-pg -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=infoc -p "$PORT:5432" postgres:16-alpine >/dev/null
i=0; until docker exec fimp01-demo-pg pg_isready -U postgres -d infoc >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 60 ] && { echo "PostgreSQL ne démarre pas"; exit 1; }; sleep 1; done
sleep 2
docker exec -i fimp01-demo-pg psql -q -U postgres -d infoc < src/test/resources/sql/schema-infocentre.sql
docker exec -i fimp01-demo-pg psql -q -U postgres -d infoc <<'SQL'
INSERT INTO REF_TIERS VALUES (1,'PP','Doe','John',NULL,'AB123456',NULL,NULL,'mohamed@email.com','0600000000','123456789012345678901234');
INSERT INTO REF_TIERS VALUES (2,'PM',NULL,NULL,'ACME SARL','BE998877','RC4455','CASA','contact@acme.ma','0522000000','111122223333444455556666');
INSERT INTO REF_CONTRAT VALUES (998877,'DOS-01','CA','AG001','AGENCE_CASA',20240501,'123456789012345678901234',1);
INSERT INTO REF_CONTRAT VALUES (2002,'DOS-2002','CA','AG002','AGENCE_RABAT',20240301,'999988887777666655554444',2);
INSERT INTO STAPCNT VALUES (202501,'EQD',998877,20250114,1,'MAD',1000000,1000000,200000,800000,20250114,'ECH',NULL,20250124);
INSERT INTO STAPCNT VALUES (202501,'EQD',2002,20240915,12,'MAD',2500555,2500555,0,2500555,20240915,'DDT','ECH',20250124);
INSERT INTO STAPCNT VALUES (202501,'EQD',2002,20241201,13,'MAD',120000,120000,120000,0,20241201,'FRS',NULL,20250124);
SQL

echo "==> 2/4 Construction du jar (si absent)"
[ -f "$JAR" ] || ./mvnw -q -B package -DskipTests

echo "==> 3/4 Lancement du job pour la date d'arrêté 2025-01-24"
rm -rf "$DEMO"; mkdir -p "$DEMO/hub" "$DEMO/recv" "$DEMO/travail"
cat > "$DEMO/CFTUTL" <<CFT
#!/bin/sh
for a in "\$@"; do case "\$a" in FNAME=*) F="\${a#FNAME=}";; NFNAME=*) N="\${a#NFNAME=}";; esac; done
cp "\$F" "$DEMO/hub/\$N" && echo "CFTU00I SEND _ Correct (simulation)"
CFT
chmod +x "$DEMO/CFTUTL"
set +e
INFOCENTRE_URL="jdbc:postgresql://localhost:$PORT/infoc" INFOCENTRE_USER=postgres INFOCENTRE_PASSWORD=demo FIMP01_REPERTOIRE="$DEMO/travail" \
  java -jar "$JAR" --date-arrete=2025-01-24 --fimp01.batch-csv.transport=CFT \
  --fimp01.batch-csv.cft.commande="$DEMO/CFTUTL" --fimp01.batch-csv.cft.repertoire-reception="$DEMO/recv" > "$DEMO/job.log" 2>&1
CODE=$?
set -e

echo "==> 4/4 Résultat"
echo "Code de sortie : $CODE (0 = OK)"
grep -o '"message":"FIMP01 terminé[^"]*"' "$DEMO/job.log" || tail -5 "$DEMO/job.log"
echo "Fichier livré au Hub (simulé) : $DEMO/hub/impayes_20250124.csv"
cat "$DEMO/hub/impayes_20250124.csv" 2>/dev/null || true
echo "Journal complet : $DEMO/job.log – État : $DEMO/travail/etat/20250124.json"
echo "Pour arrêter la base : docker rm -f fimp01-demo-pg"

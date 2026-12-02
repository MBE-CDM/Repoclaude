package ma.eqdom.middleware.fimp01.it;

import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Pattern 3 – Batch CSV transféré par CFT. Un faux CFTUTL (script) reproduit le contrat de la commande :
 * arguments SEND PART= IDF= FNAME= NFNAME= PARM=, code retour 0 = transfert accepté.
 */
@SpringBootTest(properties = {"fimp01.pattern=BATCH_CSV", "fimp01.batch-csv.transport=CFT"})
@Import({BaseIT.Horloge.class, BaseIT.SansAttente.class})
class BatchCsvCftIT extends BaseIT {
    static final Path TRAVAIL = nouveauRepertoire();
    static final Path PARTENAIRE, RECEPTION, CFTUTL;
    static {
        try {
            Path racine = Files.createTempDirectory("cft");
            PARTENAIRE = Files.createDirectories(racine.resolve("hub-in"));
            RECEPTION = Files.createDirectories(racine.resolve("recv"));
            CFTUTL = racine.resolve("CFTUTL");
            Files.writeString(CFTUTL, """
                    #!/bin/sh
                    # Faux CFTUTL : SEND PART=… IDF=… FNAME=… NFNAME=… PARM=…
                    [ "$1" = "SEND" ] || { echo "CFTU01E commande inconnue"; exit 4; }
                    for a in "$@"; do case "$a" in FNAME=*) F="${a#FNAME=}";; NFNAME=*) N="${a#NFNAME=}";; PART=*) P="${a#PART=}";; esac; done
                    [ -f "%1$s/PANNE" ] && { echo "CFTU20E PART=$P partenaire injoignable"; exit 8; }
                    cp "$F" "%1$s/$N" && echo "CFTU00I SEND _ Correct (PART=$P, NFNAME=$N)"
                    """.formatted(PARTENAIRE));
            Files.setPosixFilePermissions(CFTUTL, PosixFilePermissions.fromString("rwxr-xr-x"));
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    @DynamicPropertySource
    static void proprietes(DynamicPropertyRegistry r) {
        proprietesCommunes(r, TRAVAIL);
        r.add("fimp01.batch-csv.cft.commande", CFTUTL::toString);
        r.add("fimp01.batch-csv.cft.part", () -> "HUBPAIE");
        r.add("fimp01.batch-csv.cft.idf", () -> "FIMP01");
        r.add("fimp01.batch-csv.cft.repertoire-reception", RECEPTION::toString);
    }

    @BeforeEach
    void preparer() throws IOException {
        for (Path d : new Path[]{PARTENAIRE, RECEPTION}) try (var s = Files.list(d)) { for (Path f : s.toList()) Files.delete(f); }
        Infocentre.charge(20250124);
        Infocentre.exempleFiche();
    }

    @Test
    void transfertCftPuisRetoursRecusParCft() throws Exception {
        var r = service.lancer(null);
        assertThat(r.statut()).isEqualTo("OK");
        assertThat(r.etat().cible()).isEqualTo("cft://HUBPAIE/FIMP01");
        Path recu = PARTENAIRE.resolve("impayes_20250124.csv");
        assertThat(recu).exists();
        assertThat(Files.readAllBytes(recu)).isEqualTo(getClass().getResourceAsStream("/golden/impayes_20250124.csv").readAllBytes());

        Files.writeString(RECEPTION.resolve("import_impayes_archive_EQDOM_20250125071000.csv"), "horodatage;ligne_numero;id_impaye_cbs\r\n2025-01-25;1;998877-1-ECH\r\n");
        var retours = service.collecterRetours(J_MOINS_1);
        assertThat(retours.statut()).isEqualTo("INTEGRE");
        assertThat(retours.code()).isNull();
        assertThat(retours.etat().bilan().lignesIntegrees()).isEqualTo(1);
    }

    @Test
    void cftEnEchecE006PuisRedepot() throws Exception {
        Files.writeString(PARTENAIRE.resolve("PANNE"), "");
        var r = service.lancer(null);
        assertThat(r.code()).isEqualTo(CodeErreur.E006);
        assertThat(r.message()).contains("code retour 8").contains("3 tentatives");
        Files.delete(PARTENAIRE.resolve("PANNE"));
        assertThat(service.redeposer(J_MOINS_1).statut()).isEqualTo("OK");
        assertThat(PARTENAIRE.resolve("impayes_20250124.csv")).exists();
    }
}

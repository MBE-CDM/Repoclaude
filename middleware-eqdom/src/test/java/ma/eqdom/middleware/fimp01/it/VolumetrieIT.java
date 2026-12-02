package ma.eqdom.middleware.fimp01.it;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.file.Files;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * E2E-03 – volumétrie : 500 000 impayés traités en streaming (curseur JDBC, chunks, écriture CSV, dépôt SFTP)
 * sous -Xmx512m, avec une mémoire occupée bornée (jamais toute la photo en mémoire).
 */
@SpringBootTest(properties = {"fimp01.pattern=BATCH_CSV", "fimp01.batch-csv.transport=SFTP", "fimp01.extraction.taille-chunk=1000"})
@Import({BaseIT.Horloge.class, BaseIT.SansAttente.class})
class VolumetrieIT extends BaseIT {
    static final int VOLUME = 500_000;
    static final ServeurSftp SFTP;
    static {
        try { SFTP = new ServeurSftp().demarrer(); } catch (IOException e) { throw new IllegalStateException(e); }
    }

    @DynamicPropertySource
    static void proprietes(DynamicPropertyRegistry r) {
        proprietesCommunes(r, nouveauRepertoire());
        r.add("fimp01.extraction.taille-chunk", () -> "1000");
        r.add("fimp01.batch-csv.sftp.host", () -> "127.0.0.1");
        r.add("fimp01.batch-csv.sftp.port", SFTP::port);
        r.add("fimp01.batch-csv.sftp.user", () -> ServeurSftp.USER);
        r.add("fimp01.batch-csv.sftp.password", () -> ServeurSftp.PASSWORD);
    }

    @AfterAll static void fin() throws IOException { SFTP.arreter(); }

    @Test
    void cinqCentMilleLignesEnStreaming() throws Exception {
        var jdbc = Infocentre.jdbc();
        Infocentre.charge(20250124);
        jdbc.execute("INSERT INTO REF_TIERS SELECT g, CASE WHEN g % 10 = 0 THEN 'PM' ELSE 'PP' END, 'NOM' || g, 'PRENOM' || g, 'SOCIETE ' || g, 'AB' || lpad(g::text, 6, '0'), 'RC' || g, 'CASA', 'c' || g || '@mail.ma', '06' || lpad(g::text, 8, '0'), lpad(g::text, 24, '1') FROM generate_series(1, 1000) g");
        jdbc.execute("INSERT INTO REF_CONTRAT SELECT g, 'DOS-' || g, 'CA', 'AG' || (g % 50), 'AGENCE_' || (g % 20), 20240101, lpad(g::text, 24, '2'), g FROM generate_series(1, 1000) g");
        jdbc.execute("INSERT INTO STAPCNT SELECT 202501, 'EQD', 1 + (g % 1000), 20241201, g, 'MAD', 1000000, 1000000, (g % 3) * 100000, 1000000 - (g % 3) * 100000, 20241201, 'ECH', NULL, 20250124 FROM generate_series(1, " + VOLUME + ") g");

        AtomicLong maxUtilise = new AtomicLong();
        Runtime rt = Runtime.getRuntime();
        Thread echantillonneur = new Thread(() -> {
            while (!Thread.currentThread().isInterrupted()) {
                maxUtilise.accumulateAndGet(rt.totalMemory() - rt.freeMemory(), Math::max);
                try { Thread.sleep(20); } catch (InterruptedException e) { return; }
            }
        });
        echantillonneur.setDaemon(true);
        echantillonneur.start();
        Instant debut = Instant.now();
        var r = service.lancer(null);
        Duration duree = Duration.between(debut, Instant.now());
        echantillonneur.interrupt();

        assertThat(r.statut()).as(r.message()).isEqualTo("OK");
        assertThat(r.etat().lignesExtraites()).isEqualTo(VOLUME);
        long lignesFichier;
        try (BufferedReader b = Files.newBufferedReader(SFTP.depot().resolve("impayes_20250124.csv"))) { lignesFichier = b.lines().count(); }
        assertThat(lignesFichier).isEqualTo(VOLUME + 1L);
        System.out.printf("VOLUMETRIE : %d lignes en %d s, mémoire max utilisée %d Mo (heap max %d Mo)%n",
                VOLUME, duree.toSeconds(), maxUtilise.get() >> 20, rt.maxMemory() >> 20);
        // 500 000 lignes mappées en mémoire dépasseraient largement ce seuil (≈ 1 Ko par ligne).
        assertThat(maxUtilise.get()).isLessThan(300L << 20);
    }
}

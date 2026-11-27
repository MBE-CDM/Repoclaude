package ma.eqdom.middleware.fimp01.it;

import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * E001 : erreur SQL à l'extraction (table absente) → 3 tentatives avec back-off 1, 3, 9 min (attentes simulées),
 * puis arrêt sans dépôt et alerte. La requête de disponibilité est désactivée pour atteindre l'extraction.
 */
@SpringBootTest(properties = {"fimp01.pattern=BATCH_CSV", "fimp01.batch-csv.transport=CFT", "fimp01.batch-csv.cft.part=X", "fimp01.batch-csv.cft.idf=Y"})
@Import({BaseIT.Horloge.class, ExtractionErreurIT.Attentes.class})
class ExtractionErreurIT extends BaseIT {
    static final List<Duration> ATTENTES = new CopyOnWriteArrayList<>();

    @DynamicPropertySource
    static void proprietes(DynamicPropertyRegistry r) {
        proprietesCommunes(r, nouveauRepertoire());
        r.add("fimp01.extraction.requete-disponibilite", () -> "classpath:sql/disponibilite-toujours.sql");
        r.add("fimp01.infocentre.table-impayes", () -> "STAPCNT_ABSENTE");
    }

    @TestConfiguration
    static class Attentes {
        @Bean @Primary Attente attenteEnregistree() { return ATTENTES::add; }
    }

    @Test
    void erreurSqlRetryPuisE001() {
        var r = service.lancer(null);
        assertThat(r.code()).isEqualTo(CodeErreur.E001);
        assertThat(r.message()).contains("après 3 tentatives");
        assertThat(ATTENTES).containsExactly(Duration.ofMinutes(1), Duration.ofMinutes(3));
        assertThat(alertes.emises()).anyMatch(a -> "FIMP01-E001".equals(a.get("code")));
    }
}

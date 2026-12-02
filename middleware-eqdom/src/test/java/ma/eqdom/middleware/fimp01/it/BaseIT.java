package ma.eqdom.middleware.fimp01.it;

import ma.eqdom.middleware.fimp01.config.Attente;
import ma.eqdom.middleware.fimp01.exploitation.Fimp01Service;
import ma.eqdom.middleware.fimp01.supervision.AlerteService;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistry;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * Socle des tests d'intégration : Infocentre fictif (PostgreSQL Testcontainers), horloge fixée au 25/01/2025 07:00
 * (date d'arrêté J-1 = 24/01/2025), attentes de retry instantanées, répertoire de travail temporaire.
 */
public abstract class BaseIT {
    public static final LocalDate J_MOINS_1 = LocalDate.of(2025, 1, 24);

    @Autowired protected Fimp01Service service;
    @Autowired protected AlerteService alertes;

    protected static Path nouveauRepertoire() {
        try { return Files.createTempDirectory("fimp01-travail"); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    protected static void proprietesCommunes(DynamicPropertyRegistry r, Path travail) {
        r.add("fimp01.infocentre.url", Infocentre.PG::getJdbcUrl);
        r.add("fimp01.infocentre.username", Infocentre.PG::getUsername);
        r.add("fimp01.infocentre.password", Infocentre.PG::getPassword);
        r.add("fimp01.repertoire-travail", travail::toString);
        r.add("fimp01.cli.actif", () -> "false");
        r.add("fimp01.extraction.codes-societe", () -> "EQD,EQ2");
        r.add("fimp01.extraction.taille-chunk", () -> "2");
        r.add("fimp01.extraction.requete-disponibilite", () -> "classpath:sql/disponibilite-test.sql");
    }

    @BeforeEach
    void reinitialiser() {
        Infocentre.vider();
        alertes.emises().clear();
    }

    @TestConfiguration
    public static class Horloge {
        @Bean @Primary
        public Clock horlogeTest() { return Clock.fixed(ZonedDateTime.of(2025, 1, 25, 7, 0, 0, 0, ZoneId.of("Africa/Casablanca")).toInstant(), ZoneId.of("Africa/Casablanca")); }

    }

    /** Attentes de retry instantanées. */
    @TestConfiguration
    public static class SansAttente {
        @Bean @Primary
        public Attente attenteTest() { return d -> { }; }
    }
}

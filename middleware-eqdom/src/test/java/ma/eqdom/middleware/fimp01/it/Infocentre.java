package ma.eqdom.middleware.fimp01.it;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

/** Base Infocentre fictive (Testcontainers PostgreSQL), partagée par les tests d'intégration. */
public final class Infocentre {
    public static final PostgreSQLContainer<?> PG = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("infocentre").withUsername("infocentre").withPassword("infocentre")
            .withInitScript("sql/schema-infocentre.sql");
    static { PG.start(); }

    private Infocentre() {}

    public static JdbcTemplate jdbc() {
        return new JdbcTemplate(new DriverManagerDataSource(PG.getJdbcUrl(), PG.getUsername(), PG.getPassword()));
    }

    public static void vider() {
        jdbc().execute("TRUNCATE STAPCNT, REF_CONTRAT, REF_TIERS, CHARGEMENT_INFOCENTRE");
    }

    /** Marque le chargement nocturne de l'Infocentre comme terminé pour une date d'arrêté. */
    public static void charge(long dateArrete) {
        jdbc().update("INSERT INTO CHARGEMENT_INFOCENTRE VALUES (?, 'TERMINE')", dateArrete);
    }

    /** Impayé STAPCNT (montants en millièmes, 9(15)V9(3)). */
    public static void impaye(String codsoc, long numcnt, long datech, long numech, long mntimp, long mntreg, long rstrgl, String typech, String atypec, long datext) {
        jdbc().update("INSERT INTO STAPCNT (DATSTH, CODSOC, NUMCNT, DATECH, NUMECH, CODDEV, MNTECH, MNTIMP, MNTREG, RSTRGL, DATIMP, TYPECH, ATYPEC, DATEXT) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                datext / 100, codsoc, numcnt, datech, numech, "MAD", mntimp, mntimp, mntreg, rstrgl, datech, typech, atypec, datext);
    }

    public static void contrat(long numcnt, String dossier, String produit, long idTiers) {
        jdbc().update("INSERT INTO REF_CONTRAT VALUES (?,?,?,?,?,?,?,?)", numcnt, dossier, produit, "AG001", "AGENCE_CASA", 20240501, "123456789012345678901234", idTiers);
    }

    public static void physique(long idTiers, String nom, String prenom, String cin) {
        jdbc().update("INSERT INTO REF_TIERS VALUES (?,?,?,?,?,?,?,?,?,?,?)", idTiers, "PP", nom, prenom, null, cin, null, null, "client" + idTiers + "@email.com", "0600000000", "987654321098765432109876");
    }

    public static void morale(long idTiers, String rs, String rc) {
        jdbc().update("INSERT INTO REF_TIERS VALUES (?,?,?,?,?,?,?,?,?,?,?)", idTiers, "PM", null, null, rs, "BE998877", rc, "CASA", "contact" + idTiers + "@societe.ma", "0522000000", "111122223333444455556666");
    }

    /** Jeu de l'exemple de la fiche (contrat 998877). */
    public static void exempleFiche() {
        jdbc().update("INSERT INTO REF_TIERS VALUES (?,?,?,?,?,?,?,?,?,?,?)", 1L, "PP", "Doe", "John", null, "AB123456", null, null, "mohamed@email.com", "0600000000", "123456789012345678901234");
        jdbc().update("INSERT INTO REF_CONTRAT VALUES (?,?,?,?,?,?,?,?)", 998877L, "DOS-01", "CA", "AG001", "AGENCE_CASA", 20240501, "123456789012345678901234", 1L);
        impaye("EQD", 998877L, 20250114, 1, 1_000_000, 200_000, 800_000, "ECH", null, 20250124);
    }
}

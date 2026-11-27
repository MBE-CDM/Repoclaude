package ma.eqdom.middleware.fimp01.it;

import ma.eqdom.middleware.fimp01.exploitation.Fimp01Service;
import ma.eqdom.middleware.fimp01.fichier.LecteurPhoto;
import ma.eqdom.middleware.fimp01.mapping.EnteteHub;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import ma.eqdom.middleware.fimp01.supervision.Metriques;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Pattern 3 – Batch CSV déposé en SFTP (serveur embarqué) : scénarios AT-01…AT-07, E2E-04, RES-01…RES-05 de la fiche.
 */
@SpringBootTest(properties = {"fimp01.pattern=BATCH_CSV", "fimp01.batch-csv.transport=SFTP", "fimp01.supervision.seuil-rejet=0.2"})
@Import({BaseIT.Horloge.class, BaseIT.SansAttente.class})
@ExtendWith(OutputCaptureExtension.class)
class BatchCsvSftpIT extends BaseIT {
    static final ServeurSftp SFTP;
    static final Path TRAVAIL = nouveauRepertoire();
    static {
        try { SFTP = new ServeurSftp().demarrer(); } catch (IOException e) { throw new IllegalStateException(e); }
    }

    @DynamicPropertySource
    static void proprietes(DynamicPropertyRegistry r) {
        proprietesCommunes(r, TRAVAIL);
        r.add("fimp01.batch-csv.sftp.host", () -> "127.0.0.1");
        r.add("fimp01.batch-csv.sftp.port", SFTP::port);
        r.add("fimp01.batch-csv.sftp.user", () -> ServeurSftp.USER);
        r.add("fimp01.batch-csv.sftp.password", () -> ServeurSftp.PASSWORD);
        r.add("fimp01.batch-csv.sftp.clee-privee", () -> "");
    }

    @Autowired Fimp01Properties props;
    @Autowired Metriques metriques;

    @AfterAll static void fin() throws IOException { SFTP.arreter(); }

    @BeforeEach
    void nettoyer() throws IOException {
        for (Path d : List.of(SFTP.depot(), SFTP.retours())) try (var s = Files.list(d)) { for (Path f : s.toList()) Files.delete(f); }
        SFTP.fichiersEcrits.clear();
    }

    /** Stock du 24/01/2025 : deux sociétés paramétrées (EQD, EQ2), une non paramétrée (OTH), personnes physiques et morales. */
    private void stock() {
        Infocentre.charge(20250124);
        Infocentre.charge(20250123);
        Infocentre.charge(20250110);
        Infocentre.exempleFiche();                                                                  // EQD, PP, PARTIEL_PAYE
        Infocentre.physique(2, "Alami", "Sara", "BK112233");
        Infocentre.contrat(1001, "DOS-1001", "CA", 2);
        Infocentre.impaye("EQD", 1001, 20241201, 3, 500_000, 0, 500_000, "FIR", null, 20250124); // IMPAYE, INTERET
        Infocentre.impaye("EQD", 1001, 20241201, 3, 120_000, 120_000, 0, "FRS", null, 20250124); // PAYE (soldé à J-1), FRAIS
        Infocentre.morale(3, "ACME SARL", "RC4455");
        Infocentre.contrat(2002, "DOS-2002", "CA", 3);
        Infocentre.impaye("EQ2", 2002, 20240915, 12, 2_500_555, 0, 2_500_555, "DDT", "ECH", 20250124); // DDT → ATYPEC
        Infocentre.impaye("OTH", 9999, 20240101, 1, 100_000, 0, 100_000, "ECH", null, 20250124);   // société non paramétrée
        Infocentre.impaye("EQD", 1001, 20241101, 2, 300_000, 0, 300_000, "ECH", null, 20250123);   // autre date d'arrêté
    }

    private List<Map<String, String>> lireDepot(LocalDate d) throws IOException {
        List<Map<String, String>> l = new ArrayList<>();
        try (LecteurPhoto r = new LecteurPhoto(SFTP.depot().resolve("impayes_" + d.toString().replace("-", "") + ".csv"), props.fichier())) {
            assertThat(r.entete()).isEqualTo(EnteteHub.colonnes(props.fichier()));
            r.forEachRemaining(l::add);
        }
        return l;
    }

    @Test
    void at01_at02_at03_at04_at05_at07_extractionNominaleEtDepot(CapturedOutput sortie) throws Exception {
        stock();
        Fimp01Service.Resultat r = service.lancer(null);
        assertThat(r.statut()).isEqualTo("OK");
        assertThat(r.code()).isNull();

        // AT-05 : fichier J-1 déposé, nom et entête conformes ; le Hub n'a jamais vu qu'un .tmp en écriture.
        assertThat(SFTP.depot()).isDirectoryContaining(p -> p.getFileName().toString().equals("impayes_20250124.csv"));
        try (var s = Files.list(SFTP.depot())) { assertThat(s.map(p -> p.getFileName().toString())).containsExactly("impayes_20250124.csv"); }
        assertThat(SFTP.fichiersEcrits).containsExactly("impayes_20250124.csv.tmp");

        // AT-01 / AT-07 : tous les impayés DATEXT = J-1 des deux sociétés paramétrées, rien d'autre.
        var lignes = lireDepot(J_MOINS_1);
        assertThat(lignes).extracting(m -> m.get("id_impaye")).containsExactly("1001-3-FIR", "1001-3-FRS", "2002-12-DDT", "998877-1-ECH");

        // AT-02 : enrichissement référentiels, champs conditionnels selon le type de client.
        var pm = lignes.get(2);
        assertThat(pm).containsEntry("Client_type", "MORAL").containsEntry("client_rs", "ACME SARL").containsEntry("client_rc", "RC4455")
                .containsEntry("client_nom", "").containsEntry("agence_origine_contrat", "AGENCE_CASA").containsEntry("date_signature_contrat", "2024-05-01");
        // AT-03 : montants 2 décimales point, dates ISO. AT-04 : statut et type.
        assertThat(pm).containsEntry("montant_initial_echeance", "2500.56").containsEntry("date_echeance", "2024-09-15")
                .containsEntry("type_impaye", "ECHEANCE").containsEntry("statut_impaye", "IMPAYE").containsEntry("numero_echeance", "ECH-2024-0012");
        assertThat(lignes.get(0)).containsEntry("type_impaye", "INTERET").containsEntry("statut_impaye", "IMPAYE").containsEntry("nb_jours_impaye", "54");
        assertThat(lignes.get(1)).containsEntry("type_impaye", "FRAIS").containsEntry("statut_impaye", "PAYE");
        assertThat(lignes.get(3)).containsEntry("statut_impaye", "PARTIEL_PAYE").containsEntry("telephone", "+212600000000");

        // État, réconciliation, métriques.
        var etat = r.etat();
        assertThat(etat.lignesExtraites()).isEqualTo(4);
        assertThat(etat.lignesLivrees()).isEqualTo(4);
        assertThat(etat.sommeRestantDu()).isEqualTo("3800.56");
        assertThat(etat.cible()).startsWith("sftp://middleware@127.0.0.1");
        assertThat(metriques.compteur("fimp01.lignes.deposees", "pattern", "BATCH_CSV")).isGreaterThanOrEqualTo(4);

        // E2E-04 : aucune donnée sensible dans les journaux.
        assertThat(sortie.getAll()).contains("\"traceId\"").doesNotContain("AB123456", "BK112233", "123456789012345678901234", "mohamed@email.com", "+212600000000", "0600000000", "ACME SARL", "Alami");
    }

    @Test
    void res05_rejeuIdempotentOctetPourOctet() throws Exception {
        stock();
        assertThat(service.lancer(J_MOINS_1).statut()).isEqualTo("OK");
        byte[] premier = Files.readAllBytes(SFTP.depot().resolve("impayes_20250124.csv"));
        Files.delete(SFTP.depot().resolve("impayes_20250124.csv"));
        assertThat(service.lancer(LocalDate.of(2025, 1, 24)).statut()).isEqualTo("OK");
        assertThat(Files.readAllBytes(SFTP.depot().resolve("impayes_20250124.csv"))).isEqualTo(premier);
        // Rejeu d'une journée passée : fichier nommé avec la date demandée.
        assertThat(service.lancer(LocalDate.of(2025, 1, 23)).statut()).isEqualTo("OK");
        assertThat(lireDepot(LocalDate.of(2025, 1, 23))).extracting(m -> m.get("id_impaye")).containsExactly("1001-2-ECH");
    }

    @Test
    void res02_extractionVideAucunFichier() {
        stock();
        Fimp01Service.Resultat r = service.lancer(LocalDate.of(2025, 1, 10));
        assertThat(r.code()).isEqualTo(CodeErreur.E002);
        assertThat(SFTP.depot()).isEmptyDirectory();
        assertThat(alertes.emises()).anyMatch(a -> a.get("code").equals("FIMP01-E002"));
    }

    @Test
    void res01_infocentreNonChargeArretSansDepot() {
        // Chargement nocturne de J-1 non terminé, heure limite non configurée → arrêt immédiat sans dépôt.
        Infocentre.charge(20250123);
        Infocentre.impaye("EQD", 1001, 20241101, 2, 300_000, 0, 300_000, "ECH", null, 20250123);
        Fimp01Service.Resultat r = service.lancer(null);
        assertThat(r.code()).isEqualTo(CodeErreur.E001);
        assertThat(r.message()).contains("Infocentre non chargé");
        assertThat(SFTP.depot()).isEmptyDirectory();
    }

    @Test
    void res03_valeurHorsTableEtDoublonLignesTransmises(CapturedOutput sortie) throws Exception {
        Infocentre.charge(20250124);
        Infocentre.exempleFiche();
        Infocentre.contrat(3003, "DOS-3003", "ZZ", 1);                                              // produit inconnu
        Infocentre.impaye("EQD", 3003, 20241201, 1, 100_000, 0, 100_000, "XXX", null, 20250124);    // type inconnu
        Infocentre.impaye("EQD", 3003, 20241201, 1, 100_000, 0, 100_000, "XXX", null, 20250124);    // doublon d'id_impaye
        Infocentre.impaye("EQD", 4004, 20241201, 1, 100_000, 0, 100_000, "ECH", null, 20250124);    // sans référentiel (LEFT JOIN)
        Fimp01Service.Resultat r = service.lancer(null);
        assertThat(r.statut()).isEqualTo("OK");
        var lignes = lireDepot(J_MOINS_1);
        assertThat(lignes).hasSize(4);
        assertThat(lignes).filteredOn(m -> m.get("id_impaye").equals("3003-1-XXX")).hasSize(2).allMatch(m -> m.get("type_impaye").isEmpty() && m.get("type_produit").isEmpty());
        assertThat(lignes).filteredOn(m -> m.get("id_impaye").equals("4004-1-ECH")).singleElement().satisfies(m -> assertThat(m.get("dossier")).isEmpty());
        assertThat(r.etat().anomaliesParCode()).containsKeys("FIMP01-E003", "FIMP01-E004");
        assertThat(r.etat().anomaliesParCode().get("FIMP01-E004")).isEqualTo(4L); // type + produit × 2 lignes
        assertThat(sortie.getAll()).contains("id_impaye en double").contains("FIMP01-E004");
    }

    @Test
    void res04_sftpIndisponibleFichierConserveRedeposeALIdentique() throws Exception {
        stock();
        SFTP.arreter();
        Fimp01Service.Resultat r;
        try {
            r = service.lancer(null);
        } finally { SFTP.demarrer(); }
        assertThat(r.code()).isEqualTo(CodeErreur.E006);
        assertThat(r.message()).contains("3 tentatives");
        assertThat(SFTP.depot()).isEmptyDirectory();
        Path conserve = Path.of(props.repertoireTravail().toString(), "photos", "impayes_20250124.csv");
        assertThat(conserve).exists();

        Fimp01Service.Resultat redepot = service.redeposer(J_MOINS_1);
        assertThat(redepot.statut()).isEqualTo("OK");
        assertThat(Files.readAllBytes(SFTP.depot().resolve("impayes_20250124.csv"))).isEqualTo(Files.readAllBytes(conserve));
        // Redépôt sur un fichier déjà présent : remplacé à l'identique.
        assertThat(service.redeposer(J_MOINS_1).statut()).isEqualTo("OK");
    }

    @Test
    void at06_fichiersRetourDuHubReconciliationEtE007() throws Exception {
        stock();
        assertThat(service.lancer(null).statut()).isEqualTo("OK");
        assertThat(service.collecterRetours(J_MOINS_1).statut()).isEqualTo("EN_ATTENTE");
        // Fichiers produits par le Hub : colonnes lues par nom (entêtes partiels, colonnes supplémentaires tolérées – PO-09).
        Files.writeString(SFTP.retours().resolve("import_impayes_errors_EQDOM_20250125070500.csv"),
                "horodatage;ligne_numero;code_erreur;message_erreur;id_impaye_cbs;numero_echeance;numero_contrat;colonne_inconnue\r\n"
                        + "2025-01-25T07:05:00;3;FORMAT_RIB;RIB invalide;2002-12-DDT;ECH-2024-0012;2002;x\r\n");
        Files.writeString(SFTP.retours().resolve("import_impayes_archive_EQDOM_20250125070500.csv"),
                "horodatage;ligne_numero;id_impaye_cbs;numero_echeance\r\n2025-01-25T07:05:00;1;1001-3-FIR;ECH-2024-0003\r\n2025-01-25T07:05:00;2;1001-3-FRS;ECH-2024-0003\r\n2025-01-25T07:05:00;4;998877-1-ECH;ECH-2025-0001\r\n");
        Fimp01Service.Resultat r = service.collecterRetours(J_MOINS_1);
        assertThat(r.code()).isEqualTo(CodeErreur.E007);
        var bilan = r.etat().bilan();
        assertThat(bilan.lignesIntegrees()).isEqualTo(3);
        assertThat(bilan.lignesRejetees()).isEqualTo(1);
        assertThat(bilan.rejets()).singleElement().satisfies(x -> {
            assertThat(x.codeErreur()).isEqualTo("FORMAT_RIB");
            assertThat(x.idImpayeCbs()).isEqualTo("2002-12-DDT");
        });
        // lignes déposées (4) = archivées (3) + en erreur (1) ; taux 25 % > seuil 20 % → alerte
        assertThat(alertes.emises()).anyMatch(a -> a.get("code").equals("FIMP01-E007") && a.get("message").toString().contains("Hausse anormale"));
        assertThat(alertes.emises()).noneMatch(a -> a.get("message").toString().contains("écart"));
    }
}

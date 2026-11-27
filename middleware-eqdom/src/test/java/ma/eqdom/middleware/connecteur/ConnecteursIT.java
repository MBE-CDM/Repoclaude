package ma.eqdom.middleware.connecteur;

import ma.eqdom.middleware.moteur.RegistreFlux;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.testcontainers.containers.RabbitMQContainer;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/** Connecteurs réels : listener RabbitMQ (broker Testcontainers), répertoire surveillé et API, avec dépôt local. */
class ConnecteursIT {
    static final RabbitMQContainer RABBIT = new RabbitMQContainer("rabbitmq:3.13-management-alpine");
    static { RABBIT.start(); }

    @TempDir Path dir;
    CachingConnectionFactory cf;
    ThreadPoolTaskScheduler ts;
    ConnecteursProperties props;
    RegistreFlux registre;

    @BeforeEach
    void init() throws Exception {
        cf = new CachingConnectionFactory(RABBIT.getHost(), RABBIT.getAmqpPort());
        cf.setUsername(RABBIT.getAdminUsername()); cf.setPassword(RABBIT.getAdminPassword());
        ts = new ThreadPoolTaskScheduler(); ts.initialize();
        props = new ConnecteursProperties(true, dir.resolve("donnees").toString(), dir.resolve("entree").toString(),
                new ConnecteursProperties.Depot("LOCAL", dir.resolve("hub").toString(), null, null, null, null, null),
                List.of(Duration.ofMillis(10)), Duration.ofSeconds(60), "SIMULATION", Map.of());
        registre = new RegistreFlux(dir.resolve("flux-importes"));
    }

    @AfterEach
    void fin() { ts.shutdown(); cf.destroy(); }

    private ConnecteurRabbitMq rabbit(String code) {
        DefinitionFlux d = registre.get(code).orElseThrow();
        return new ConnecteurRabbitMq(d, props, new StockageFlux(Path.of(props.repertoire()), code), new DepotFichier(props.depot()), Clock.systemDefaultZone(), cf, ts);
    }

    private static void attendre(java.util.function.BooleanSupplier c) throws InterruptedException {
        for (int i = 0; i < 100 && !c.getAsBoolean(); i++) Thread.sleep(100);
        assertThat(c.getAsBoolean()).isTrue();
    }

    @Test
    void fpay01_listener_lot_dlq_cloture_et_persistance() throws Exception {
        ConnecteurRabbitMq c = rabbit("FPAY01");
        c.demarrer();
        assertThat(c.etat()).isEqualTo(ConnecteurFlux.Etat.DEMARRE);
        String exemple = registre.get("FPAY01").orElseThrow().exemples().get(1).entree();
        for (var m : ma.eqdom.middleware.moteur.MoteurTest.JSON.readTree(exemple)) c.publier(m.toString());
        attendre(() -> ((Map<?, ?>) c.vue().get("compteurs")).get("recus").equals(3L));
        Map<String, Object> v = c.vue();
        assertThat(v.get("compteurs")).asString().contains("acceptes=1", "rejetes=1", "doublons=1");
        attendre(() -> c.profondeurs()[1] == 1);
        assertThat(((Map<?, ?>) v.get("lotEnCours")).get("lignes")).isEqualTo(1);

        // Redémarrage : le lot en cours est conservé
        c.arreter();
        ConnecteurRabbitMq c2 = rabbit("FPAY01");
        assertThat(((Map<?, ?>) c2.vue().get("lotEnCours")).get("lignes")).isEqualTo(1);

        StockageFlux.Lot lot = c2.cloturerLot("test");
        assertThat(lot.statut()).isEqualTo("DEPOSE");
        Path hub = dir.resolve("hub/in/fpay-01");
        assertThat(hub.resolve(lot.nom())).exists();
        assertThat(Files.readString(hub.resolve(lot.nom()))).contains("TRAILER;1;");
        try (Stream<Path> s = Files.list(hub)) { assertThat(s.map(p -> p.getFileName().toString())).anyMatch(n -> n.endsWith(".ok")); }
        assertThat(((Map<?, ?>) c2.vue().get("lotEnCours")).get("lignes")).isEqualTo(0);
        assertThat(c2.lireDlq(10)).hasSize(1);
    }

    @Test
    void depot_en_echec_puis_redepot() throws Exception {
        Files.createDirectories(dir.resolve("hub/in"));
        Files.writeString(dir.resolve("hub/in/fpay-05"), "pas un répertoire");
        ConnecteurRabbitMq c = rabbit("FPAY05");
        c.recevoir(registre.get("FPAY05").orElseThrow().exemples().get(0).entree(), "MESSAGE");
        StockageFlux.Lot ko = c.cloturerLot("test");
        assertThat(ko.statut()).isEqualTo("ECHEC_DEPOT");
        Files.delete(dir.resolve("hub/in/fpay-05"));
        assertThat(c.redeposer(ko.nom()).statut()).isEqualTo("DEPOSE");
    }

    @Test
    void fpay02_repertoire_surveille_compte_rendu_et_rejeu_ignore() throws Exception {
        DefinitionFlux d = registre.get("FPAY02").orElseThrow();
        ConnecteurRepertoire c = new ConnecteurRepertoire(d, props, new StockageFlux(Path.of(props.repertoire()), "FPAY02"), new DepotFichier(props.depot()), Clock.systemDefaultZone(), ts);
        c.demarrer();
        c.deposerTest("SORT_TEST_001.csv", d.exemples().get(0).entree());
        c.scruter();
        try (Stream<Path> s = Files.list(dir.resolve("entree/out/fpay-02"))) {
            assertThat(s.map(p -> p.getFileName().toString())).contains("FPAY02_CR_SORT_TEST_001.csv");
        }
        assertThat(c.vue().get("compteurs")).asString().contains("acceptes=2");
        c.deposerTest("SORT_TEST_001.csv", d.exemples().get(0).entree());
        c.scruter();
        assertThat(c.vue().get("journal")).asString().contains("IGNORE");
        c.arreter();
    }

    @Test
    void fpay06_api_exposee_idempotente() {
        DefinitionFlux d = registre.get("FPAY06").orElseThrow();
        ConnecteurApi c = new ConnecteurApi(d, props, new StockageFlux(Path.of(props.repertoire()), "FPAY06"), new DepotFichier(props.depot()), Clock.systemDefaultZone());
        String corps = d.exemples().get(0).entree();
        assertThat(c.recevoirRequete(corps).statut()).isEqualTo(503);
        c.demarrer();
        assertThat(c.chemin()).isEqualTo("/api/fpay06/v1/paiements-recus");
        ConnecteurApi.Reponse r = c.recevoirRequete(corps);
        assertThat(r.statut()).isEqualTo(201);
        assertThat(r.corps()).contains("VALIDATED");
        ConnecteurApi.Reponse r2 = c.recevoirRequete(corps);
        assertThat(r2.statut()).isEqualTo(409);
        assertThat(r2.corps()).contains("ALREADY_INTEGRATED");
    }
}

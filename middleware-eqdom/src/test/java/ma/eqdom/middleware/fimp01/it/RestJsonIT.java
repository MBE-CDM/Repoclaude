package ma.eqdom.middleware.fimp01.it;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.stubbing.Scenario;
import ma.eqdom.middleware.fimp01.supervision.CodeErreur;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;
import static org.assertj.core.api.Assertions.assertThat;

/** Pattern 2 – API REST synchrone (Hub simulé par WireMock) : retry sur 503, refus 4xx sans retry, bilan immédiat. */
@SpringBootTest(properties = {"fimp01.pattern=REST_JSON", "fimp01.rest.taille-lot=2", "fimp01.rest.auth.type=BEARER", "fimp01.rest.auth.jeton=jeton-test"})
@Import({BaseIT.Horloge.class, BaseIT.SansAttente.class})
class RestJsonIT extends BaseIT {
    static final WireMockServer HUB = new WireMockServer(options().dynamicPort());
    static { HUB.start(); }
    static final String BASE = "/api/v1/impayes/photos/2025-01-24";

    @DynamicPropertySource
    static void proprietes(DynamicPropertyRegistry r) {
        proprietesCommunes(r, nouveauRepertoire());
        r.add("fimp01.rest.url-base", HUB::baseUrl);
    }

    @AfterAll static void fin() { HUB.stop(); }

    @BeforeEach
    void stock() {
        HUB.resetAll();
        Infocentre.charge(20250124);
        Infocentre.exempleFiche();
        Infocentre.physique(2, "Alami", "Sara", "BK112233");
        Infocentre.contrat(1001, "DOS-1001", "CA", 2);
        for (int i = 1; i <= 4; i++) Infocentre.impaye("EQD", 1001, 20241201, i, 100_000, 0, 100_000, "ECH", null, 20250124);
    }

    @Test
    void livraisonSynchroneAvecRetryEtBilanImmediat() {
        HUB.stubFor(put(BASE).willReturn(status(201)));
        HUB.stubFor(post(BASE + "/lots/1").inScenario("503").whenScenarioStateIs(Scenario.STARTED).willReturn(status(503)).willSetStateTo("ok"));
        HUB.stubFor(post(BASE + "/lots/1").inScenario("503").whenScenarioStateIs("ok").willReturn(okJson("{\"acceptees\":2,\"rejets\":[]}")));
        HUB.stubFor(post(BASE + "/lots/2").willReturn(okJson("{\"acceptees\":1,\"rejets\":[{\"ligne_numero\":\"4\",\"code_erreur\":\"FORMAT_CIN\",\"message_erreur\":\"CIN invalide\",\"id_impaye_cbs\":\"1001-3-ECH\",\"numero_echeance\":\"ECH-2024-0003\"}]}")));
        HUB.stubFor(post(BASE + "/lots/3").willReturn(okJson("{\"acceptees\":1,\"rejets\":[]}")));
        HUB.stubFor(post(BASE + "/cloture").willReturn(okJson("{\"statut\":\"INTEGREE\",\"lignesIntegrees\":4,\"lignesRejetees\":1}")));

        var r = service.lancer(null);
        assertThat(r.statut()).isEqualTo("OK");
        assertThat(r.code()).isEqualTo(CodeErreur.E007); // synchrone : le rejet est connu dès la livraison
        var bilan = r.etat().bilan();
        assertThat(bilan.lignesIntegrees()).isEqualTo(4);
        assertThat(bilan.lignesRejetees()).isEqualTo(1);
        assertThat(bilan.rejets()).singleElement().satisfies(x -> assertThat(x.codeErreur()).isEqualTo("FORMAT_CIN"));

        HUB.verify(1, putRequestedFor(urlEqualTo(BASE)).withHeader("Authorization", equalTo("Bearer jeton-test"))
                .withHeader("Idempotency-Key", equalTo("FIMP01-20250124-DEBUT")).withRequestBody(matchingJsonPath("$.nbLignesAnnoncees", equalTo("5"))));
        HUB.verify(2, postRequestedFor(urlEqualTo(BASE + "/lots/1")).withHeader("Idempotency-Key", equalTo("FIMP01-20250124-000001")));
        HUB.verify(1, postRequestedFor(urlEqualTo(BASE + "/lots/3")).withRequestBody(matchingJsonPath("$.nbLignes", equalTo("1"))));
        HUB.verify(1, postRequestedFor(urlEqualTo(BASE + "/cloture")).withRequestBody(matchingJsonPath("$.nbLots", equalTo("3")))
                .withRequestBody(matchingJsonPath("$[?(@.sommeRestantDu == 1200)]")));
        // L'état contient déjà le bilan : collecte des retours sans nouvel appel.
        assertThat(service.collecterRetours(J_MOINS_1).code()).isEqualTo(CodeErreur.E007);
    }

    @Test
    void refus4xxSansRetryE006() {
        HUB.stubFor(put(BASE).willReturn(aResponse().withStatus(400).withBody("{\"erreur\":\"dateArrete invalide\"}")));
        var r = service.lancer(null);
        assertThat(r.code()).isEqualTo(CodeErreur.E006);
        assertThat(r.message()).contains("sans retry").contains("HTTP 400");
        HUB.verify(1, putRequestedFor(urlEqualTo(BASE)));
        HUB.verify(0, postRequestedFor(urlMatching(".*/lots/.*")));
    }
}

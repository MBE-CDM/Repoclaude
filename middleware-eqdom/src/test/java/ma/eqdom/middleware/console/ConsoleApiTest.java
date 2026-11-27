package ma.eqdom.middleware.console;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** API de la console : liste, test d'un exemple de fiche, import d'une fiche .docx, enregistrement d'un flux. */
@SpringBootTest(properties = {"middleware.flux.repertoire=target/flux-test"})
@AutoConfigureMockMvc
@ActiveProfiles("console")
class ConsoleApiTest {
    @Autowired MockMvc mvc;

    @Test void listeDesFluxAvecLeurPattern() throws Exception {
        mvc.perform(get("/console/api/flux")).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].code", hasItems("FIMP01", "FPAY01", "FPAY02", "FPAY05", "FPAY06")))
                .andExpect(jsonPath("$[?(@.code == 'FPAY02')].pattern.entree", contains("BATCH_CSV")))
                .andExpect(jsonPath("$[?(@.code == 'FPAY02')].pattern.sortie", contains("REST_JSON")));
    }

    @Test void testDeLExempleFpay01IdentiqueALaFiche() throws Exception {
        String entree = "{\"eventId\":\"550e8400-e29b-41d4-a716-446655440000\",\"country\":\"MA\",\"ProjectID\":2026111601,\"companyID\":\"EQDOM\",\"contractId\":4500123,\"customerId\":778899,\"lastName\":\"EL ALAMI\",\"postalAddress\":\"12 RUE X CASABLANCA\",\"Iban\":\"007780000123456789012345\",\"eventcode\":\"NAT01\",\"Maturity\":{\"duedate\":\"2026-11-20\"},\"dueDate\":\"2026-11-20\",\"maturityAmount\":1523.50,\"interestsAmount\":0.00,\"directDebitId\":900012345,\"presentationType\":\"INITIAL\",\"contractType\":\"303\"}";
        String body = "{\"code\":\"FPAY01\",\"entree\":" + new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(entree)
                + ",\"options\":{\"dateTraitement\":\"2026-11-16T21:00:00\",\"exemple\":\"Exemple de la fiche (§ 6)\"}}";
        mvc.perform(post("/console/api/tester").contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("OK"))
                .andExpect(jsonPath("$.comparaisons[0].identique").value(true))
                .andExpect(jsonPath("$.sorties[0].destination").value("sftp://hub-paiement/in/fpay-01/FPAY01_LOT_20261116_210000_001.csv"));
    }

    @Test void messageNonConformeRejeteAvecLeCodeDeLaFiche() throws Exception {
        mvc.perform(post("/console/api/tester").contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"FPAY01\",\"entree\":\"{ pas du json\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.statut").value("REJETE")).andExpect(jsonPath("$.resume", startsWith("FPAY01-E001")));
    }

    @Test void importDUneFicheEtEnregistrement() throws Exception {
        var fiche = new MockMultipartFile("fiche", "FPAY-05.docx", "application/octet-stream", getClass().getResourceAsStream("/fiches/FPAY-05.docx").readAllBytes());
        String yaml = new com.fasterxml.jackson.databind.ObjectMapper().readTree(
                mvc.perform(multipart("/console/api/fiches/importer").file(fiche)).andExpect(status().isOk())
                        .andExpect(jsonPath("$.definition.code").value("FPAY05"))
                        .andExpect(jsonPath("$.definition.statut").value("BROUILLON"))
                        .andExpect(jsonPath("$.contrats[*].connecteur", contains("RABBITMQ_JSON", "BATCH_CSV")))
                        .andReturn().getResponse().getContentAsString()).get("yaml").asText();
        String yamlRenomme = yaml.replaceFirst("code: FPAY05", "code: FPAY05BIS");
        mvc.perform(post("/console/api/flux").contentType(MediaType.TEXT_PLAIN).content(yamlRenomme)).andExpect(status().isOk()).andExpect(jsonPath("$.code").value("FPAY05BIS"));
        mvc.perform(get("/console/api/flux/FPAY05BIS")).andExpect(status().isOk()).andExpect(jsonPath("$.definition.pattern.cardinalite").value("N messages → 1 lot"));
    }

    @Test void ficheNonDocxRefusee() throws Exception {
        mvc.perform(multipart("/console/api/fiches/importer").file(new MockMultipartFile("fiche", "x.txt", "text/plain", "x".getBytes())))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.erreur", containsString(".docx")));
    }
}

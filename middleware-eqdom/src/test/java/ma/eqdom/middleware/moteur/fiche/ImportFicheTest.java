package ma.eqdom.middleware.moteur.fiche;

import ma.eqdom.middleware.moteur.MoteurTest;
import ma.eqdom.middleware.moteur.RegistreFlux;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.Connecteur;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Détection du pattern et génération d'un brouillon de flux à partir des fiches .docx réelles. */
class ImportFicheTest {

    static ImportFiche.Resultat importer(String fiche) throws Exception {
        try (var in = ImportFicheTest.class.getResourceAsStream("/fiches/" + fiche + ".docx")) { return ImportFiche.importer(in, fiche + ".docx"); }
    }

    @Test void detectionDesPatternsDesCinqFiches() throws Exception {
        Map<String, String[]> attendu = Map.of(
                "FIMP-01", new String[]{"FIMP01", "SQL", "BATCH_CSV", "N lignes → 1 fichier"},
                "FPAY-01", new String[]{"FPAY01", "RABBITMQ_JSON", "BATCH_CSV", "N messages → 1 lot"},
                "FPAY-05", new String[]{"FPAY05", "RABBITMQ_JSON", "BATCH_CSV", "N messages → 1 lot"},
                "FPAY-02", new String[]{"FPAY02", "BATCH_CSV", "REST_JSON", "1 lot → N appels API"},
                "FPAY-06", new String[]{"FPAY06", "REST_JSON", "REST_JSON", "1 appel → 3 API chaînées"});
        for (var e : attendu.entrySet()) {
            var r = importer(e.getKey());
            var d = r.definition();
            System.out.println("== " + e.getKey() + " " + d.pattern() + " stats=" + r.statistiques() + "\n   avertissements=" + r.avertissements());
            assertThat(d.code()).isEqualTo(e.getValue()[0]);
            assertThat(d.pattern().entree()).isEqualTo(Connecteur.valueOf(e.getValue()[1]));
            assertThat(d.pattern().sortie()).isEqualTo(Connecteur.valueOf(e.getValue()[2]));
            assertThat(d.pattern().cardinalite()).isEqualTo(e.getValue()[3]);
            assertThat(d.statut()).isEqualTo("BROUILLON");
            assertThat(d.erreurs()).isNotEmpty();
            RegistreFlux.lire(RegistreFlux.ecrire(d)); // le brouillon est un YAML relisible
        }
    }

    @Test void brouillonsFpay01Et05ReproduisentLExempleDeLaFicheSansRetouche() throws Exception {
      for (String fiche : new String[]{"FPAY-01", "FPAY-05"}) {
        var d = importer(fiche).definition();
        assertThat(d.mapping()).hasSize(25);
        assertThat(d.exemples()).hasSize(1);
        var ex = d.exemples().get(0);
        var r = new MoteurTest(d, Map.of("dateTraitement", "2026-11-16T21:00:00", "exemple", ex.nom())).executer(ex.entree());
        System.out.println(r.sorties.isEmpty() ? r.resume : r.sorties.get(0).contenu);
        assertThat(r.comparaisons).singleElement().satisfies(c -> assertThat(c.identique()).as(c.difference()).isTrue());
      }
    }
}
